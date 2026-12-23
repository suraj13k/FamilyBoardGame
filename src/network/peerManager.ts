import Peer, { DataConnection } from 'peerjs';
import { chooseBotDecision } from '../game/botAI';
import {
  INACTIVITY_TIMEOUT_MS,
  createInitialRoomState,
  createSeatsForMode,
  endTurnInManualMode,
  handleTurnTimeout,
  nextBotName,
  pickCardInManualMode,
  playCardMove,
  replaceDeadCardManually,
  sanitizeStateForPlayer,
  startGame,
} from '../game/engine';
import {
  AuthoritativeRoomState,
  ClientRoomState,
  GAME_MODES,
  GuestToHostMessage,
  HostToGuestMessage,
  RoomSettings,
} from '../game/types';

const ROOM_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'fbg-seq-room-';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

export function generatePlayerId(): string {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function buildInviteLink(roomCode: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode.toUpperCase());
  return url.toString();
}

export type ConnectionRole = 'idle' | 'host' | 'guest';

export interface PeerCallbacks {
  onStateUpdate: (state: ClientRoomState) => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
  onRoomClosed: (reason: string) => void;
  onConnectionStatus: (status: 'connecting' | 'connected' | 'local-only') => void;
}

/**
 * Host-authoritative PeerJS (WebRTC) room controller.
 * - Host owns canonical AuthoritativeRoomState, validates all moves, runs timers & bots,
 *   enforces 15-minute inactivity auto-clear, and broadcasts per-player sanitized states.
 * - Guests connect via 6-character room code, enter only a nickname, and send action intents.
 */
export class PeerRoomManager {
  private role: ConnectionRole = 'idle';
  private peer: Peer | null = null;
  private hostConnections: Map<string, { conn: DataConnection; playerId: string | null }> =
    new Map();
  private guestConnection: DataConnection | null = null;

  private myPlayerId: string = generatePlayerId();
  private hostState: AuthoritativeRoomState | null = null;
  private callbacks: PeerCallbacks;

  private tickIntervalId: number | null = null;
  private botTimeoutId: number | null = null;

  constructor(callbacks: PeerCallbacks) {
    this.callbacks = callbacks;
  }

  public getRole(): ConnectionRole {
    return this.role;
  }

  public getPlayerId(): string {
    return this.myPlayerId;
  }

  public createRoom(
    nickname: string,
    settings: RoomSettings,
    preferredCode?: string
  ): Promise<string> {
    this.destroy();

    this.role = 'host';
    this.myPlayerId = generatePlayerId();
    const roomCode = (preferredCode || generateRoomCode()).toUpperCase();
    const peerId = `${PEER_PREFIX}${roomCode}`;

    this.hostState = createInitialRoomState(
      roomCode,
      this.myPlayerId,
      nickname,
      settings
    );

    this.callbacks.onConnectionStatus('connecting');
    this.emitHostStateToSelf();
    this.startHostLoops();

    return new Promise((resolve) => {
      let settled = false;
      const peer = new Peer(peerId, {
        debug: 0,
      });
      this.peer = peer;

      const fallbackTimer = window.setTimeout(() => {
        if (!settled && this.role === 'host') {
          settled = true;
          // Allow host to play locally with bots even if public PeerServer is slow
          this.callbacks.onConnectionStatus('local-only');
          resolve(roomCode);
        }
      }, 6500);

      peer.on('open', () => {
        window.clearTimeout(fallbackTimer);
        if (!settled) {
          settled = true;
          this.callbacks.onConnectionStatus('connected');
          resolve(roomCode);
        }
      });

      peer.on('connection', (conn) => {
        this.attachHostDataConnection(conn);
      });

      peer.on('error', (err) => {
        window.clearTimeout(fallbackTimer);
        if (err.type === 'unavailable-id' && !settled) {
          // Extremely rare room code collision — retry with a fresh code
          settled = true;
          const retryCode = generateRoomCode();
          this.createRoom(nickname, settings, retryCode).then(resolve);
          return;
        }
        if (!settled) {
          settled = true;
          this.callbacks.onConnectionStatus('local-only');
          this.callbacks.onNotice(
            'Peer signaling is temporarily unreachable — you can still play locally with AI bots.'
          );
          resolve(roomCode);
        }
      });
    });
  }

  public joinRoom(roomCodeInput: string, nickname: string): Promise<void> {
    this.destroy();

    const cleanCode = roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length !== 6) {
      return Promise.reject(new Error('Please enter a valid 6-character room code.'));
    }

    this.role = 'guest';
    this.myPlayerId = generatePlayerId();
    this.callbacks.onConnectionStatus('connecting');

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      const connectTimeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.destroy();
          reject(
            new Error(
              `Could not find room ${cleanCode}. Check the code and ask the host if the room is open.`
            )
          );
        }
      }, 10000);

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, {
          reliable: true,
        });
        this.guestConnection = conn;

        conn.on('open', () => {
          const joinMsg: GuestToHostMessage = {
            type: 'JOIN_REQUEST',
            playerId: this.myPlayerId,
            nickname: nickname.trim() || 'Guest',
          };
          conn.send(joinMsg);
        });

        conn.on('data', (raw) => {
          const msg = raw as HostToGuestMessage;
          if (!msg || typeof msg !== 'object') return;

          if (msg.type === 'STATE_SYNC') {
            if (!settled) {
              settled = true;
              window.clearTimeout(connectTimeout);
              this.callbacks.onConnectionStatus('connected');
              resolve();
            }
            this.callbacks.onStateUpdate(msg.state);
          } else if (msg.type === 'JOIN_REJECTED') {
            if (!settled) {
              settled = true;
              window.clearTimeout(connectTimeout);
              this.destroy();
              reject(new Error(msg.reason));
            }
          } else if (msg.type === 'ACTION_ERROR') {
            this.callbacks.onError(msg.message);
          } else if (msg.type === 'ROOM_CANCELLED' || msg.type === 'ROOM_EXPIRED') {
            this.destroy();
            this.callbacks.onRoomClosed(msg.reason);
          }
        });

        conn.on('close', () => {
          if (this.role === 'guest') {
            this.destroy();
            this.callbacks.onRoomClosed('Disconnected from host — room ended.');
          }
        });

        conn.on('error', () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(connectTimeout);
            this.destroy();
            reject(new Error(`Unable to connect to room ${cleanCode}.`));
          }
        });
      });

      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(connectTimeout);
          this.destroy();
          if (err.type === 'peer-unavailable') {
            reject(new Error(`Room ${cleanCode} was not found or has already closed.`));
          } else {
            reject(new Error('Could not connect to PeerJS network. Please try again.'));
          }
        }
      });
    });
  }

  private attachHostDataConnection(conn: DataConnection): void {
    this.hostConnections.set(conn.peer, { conn, playerId: null });

    conn.on('data', (raw) => {
      const msg = raw as GuestToHostMessage;
      if (!msg || typeof msg !== 'object' || !this.hostState) return;
      this.handleGuestMessage(conn, msg);
    });

    conn.on('close', () => {
      const entry = this.hostConnections.get(conn.peer);
      this.hostConnections.delete(conn.peer);
      if (entry?.playerId && this.hostState) {
        this.handlePlayerDisconnect(entry.playerId);
      }
    });
  }

  private handleGuestMessage(conn: DataConnection, msg: GuestToHostMessage): void {
    if (!this.hostState) return;

    if (msg.type === 'JOIN_REQUEST') {
      const cleanNick = msg.nickname.trim().slice(0, 18) || 'Guest';

      // Check if room already in progress
      if (this.hostState.phase !== 'LOBBY') {
        // Allow reconnect if matching a disconnected human nickname
        const reconnectSeat = this.hostState.seats.find(
          (s) =>
            !s.isBot &&
            !s.connected &&
            s.playerId &&
            s.nickname.toLowerCase() === cleanNick.toLowerCase()
        );
        if (reconnectSeat && reconnectSeat.playerId) {
          const oldId = reconnectSeat.playerId;
          const nextSeats = this.hostState.seats.map((s) =>
            s.seatIndex === reconnectSeat.seatIndex
              ? { ...s, playerId: msg.playerId, connected: true }
              : s
          );
          const nextHands = { ...this.hostState.hands };
          nextHands[msg.playerId] = nextHands[oldId] ?? [];
          if (oldId !== msg.playerId) delete nextHands[oldId];

          this.hostConnections.set(conn.peer, { conn, playerId: msg.playerId });
          this.hostState = {
            ...this.hostState,
            seats: nextSeats,
            hands: nextHands,
            lastActivityAt: Date.now(),
          };
          this.broadcastHostState();
          return;
        }

        const rejectMsg: HostToGuestMessage = {
          type: 'JOIN_REJECTED',
          reason: 'This game is already in progress.',
        };
        conn.send(rejectMsg);
        window.setTimeout(() => conn.close(), 150);
        return;
      }

      // Find an open seat (prefer empty seat; if full of bots, replace a bot!)
      let seatIdx = this.hostState.seats.findIndex((s) => s.playerId === null);
      if (seatIdx === -1) {
        seatIdx = this.hostState.seats.findIndex((s) => s.isBot);
      }

      if (seatIdx === -1) {
        const rejectMsg: HostToGuestMessage = {
          type: 'JOIN_REJECTED',
          reason: `Room is full (${this.hostState.seats.length}/${this.hostState.seats.length} players).`,
        };
        conn.send(rejectMsg);
        window.setTimeout(() => conn.close(), 150);
        return;
      }

      // Ensure unique nickname
      let uniqueName = cleanNick;
      const existingNames = new Set(
        this.hostState.seats
          .filter((s) => s.playerId !== null && s.seatIndex !== seatIdx)
          .map((s) => s.nickname.toLowerCase())
      );
      let suffix = 2;
      while (existingNames.has(uniqueName.toLowerCase())) {
        uniqueName = `${cleanNick} ${suffix++}`;
      }

      this.hostConnections.set(conn.peer, { conn, playerId: msg.playerId });
      const nextSeats = this.hostState.seats.map((s) =>
        s.seatIndex === seatIdx
          ? {
              ...s,
              playerId: msg.playerId,
              nickname: uniqueName,
              isBot: false,
              isHost: false,
              connected: true,
              cardCount: 0,
            }
          : s
      );

      this.hostState = {
        ...this.hostState,
        seats: nextSeats,
        lastActivityAt: Date.now(),
      };
      this.broadcastHostState();
      return;
    }

    if (msg.type === 'LEAVE_ROOM') {
      this.handlePlayerDisconnect(msg.playerId);
      conn.close();
      return;
    }

    if (msg.type === 'SWITCH_SEAT') {
      this.hostSwitchSeat(msg.playerId, msg.targetSeatIndex);
      return;
    }

    if (msg.type === 'PLAY_CARD') {
      const res = playCardMove(this.hostState, msg.playerId, msg.cardId, msg.row, msg.col);
      if (res.error) {
        conn.send({ type: 'ACTION_ERROR', message: res.error } as HostToGuestMessage);
        return;
      }
      if (res.state) {
        this.hostState = res.state;
        this.broadcastHostState();
        this.scheduleBotIfNeeded();
      }
      return;
    }

    if (msg.type === 'PICK_CARD') {
      const res = pickCardInManualMode(this.hostState, msg.playerId);
      if (res.error) {
        conn.send({ type: 'ACTION_ERROR', message: res.error } as HostToGuestMessage);
        return;
      }
      if (res.state) {
        this.hostState = res.state;
        this.broadcastHostState();
        this.scheduleBotIfNeeded();
      }
      return;
    }

    if (msg.type === 'END_TURN') {
      const res = endTurnInManualMode(this.hostState, msg.playerId);
      if (res.error) {
        conn.send({ type: 'ACTION_ERROR', message: res.error } as HostToGuestMessage);
        return;
      }
      if (res.state) {
        this.hostState = res.state;
        this.broadcastHostState();
        this.scheduleBotIfNeeded();
      }
      return;
    }

    if (msg.type === 'REPLACE_DEAD_CARD') {
      const res = replaceDeadCardManually(this.hostState, msg.playerId, msg.cardId);
      if (res.error) {
        conn.send({ type: 'ACTION_ERROR', message: res.error } as HostToGuestMessage);
        return;
      }
      if (res.state) {
        this.hostState = res.state;
        this.broadcastHostState();
      }
    }
  }

  private handlePlayerDisconnect(playerId: string): void {
    if (!this.hostState) return;
    if (this.hostState.phase === 'LOBBY') {
      const nextSeats = this.hostState.seats.map((s) =>
        s.playerId === playerId
          ? {
              ...s,
              playerId: null,
              nickname: '',
              isBot: false,
              isHost: false,
              connected: false,
              cardCount: 0,
            }
          : s
      );
      this.hostState = {
        ...this.hostState,
        seats: nextSeats,
        lastActivityAt: Date.now(),
      };
      this.broadcastHostState();
    } else {
      // Mid-game disconnect: mark player disconnected so they can reconnect or host can swap to bot
      const nextSeats = this.hostState.seats.map((s) =>
        s.playerId === playerId ? { ...s, connected: false } : s
      );
      this.hostState = {
        ...this.hostState,
        seats: nextSeats,
        lastActivityAt: Date.now(),
      };
      this.broadcastHostState();
    }
  }

  // ===== Host-Only Room Controls =====

  public updateSettings(partial: Partial<RoomSettings>): void {
    if (this.role !== 'host' || !this.hostState) return;

    const nextSettings: RoomSettings = {
      ...this.hostState.settings,
      ...partial,
    };

    let nextSeats = this.hostState.seats;
    if (partial.mode && partial.mode !== this.hostState.settings.mode && this.hostState.phase === 'LOBBY') {
      nextSeats = createSeatsForMode(partial.mode, this.hostState.seats);
    }

    this.hostState = {
      ...this.hostState,
      settings: nextSettings,
      seats: nextSeats,
      targetSequences: GAME_MODES[nextSettings.mode].targetSequences,
      lastActivityAt: Date.now(),
    };
    this.broadcastHostState();
  }

  public addBotToSeat(seatIndex: number): void {
    if (this.role !== 'host' || !this.hostState || this.hostState.phase !== 'LOBBY') return;
    const seat = this.hostState.seats[seatIndex];
    if (!seat || seat.playerId !== null) return;

    const botId = `bot_${Date.now().toString(36)}_${seatIndex}_${Math.random().toString(36).slice(2, 5)}`;
    const botName = nextBotName(this.hostState.seats);

    const nextSeats = this.hostState.seats.map((s) =>
      s.seatIndex === seatIndex
        ? {
            ...s,
            playerId: botId,
            nickname: botName,
            isBot: true,
            isHost: false,
            connected: true,
            cardCount: 0,
          }
        : s
    );

    this.hostState = {
      ...this.hostState,
      seats: nextSeats,
      lastActivityAt: Date.now(),
    };
    this.broadcastHostState();
  }

  public fillEmptySeatsWithBots(): void {
    if (this.role !== 'host' || !this.hostState || this.hostState.phase !== 'LOBBY') return;
    const seats = [...this.hostState.seats];
    let changed = false;

    for (let i = 0; i < seats.length; i++) {
      if (seats[i].playerId === null) {
        const botName = nextBotName(seats);
        seats[i] = {
          ...seats[i],
          playerId: `bot_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 5)}`,
          nickname: botName,
          isBot: true,
          isHost: false,
          connected: true,
          cardCount: 0,
        };
        changed = true;
      }
    }

    if (changed) {
      this.hostState = {
        ...this.hostState,
        seats,
        lastActivityAt: Date.now(),
      };
      this.broadcastHostState();
    }
  }

  public removeSeatOccupant(seatIndex: number): void {
    if (this.role !== 'host' || !this.hostState || this.hostState.phase !== 'LOBBY') return;
    const seat = this.hostState.seats[seatIndex];
    if (!seat || !seat.playerId || seat.isHost) return;

    if (!seat.isBot) {
      // Kick human guest gracefully
      for (const [peerId, entry] of this.hostConnections.entries()) {
        if (entry.playerId === seat.playerId) {
          entry.conn.send({
            type: 'ROOM_CANCELLED',
            reason: 'The host removed you from the room.',
          } as HostToGuestMessage);
          window.setTimeout(() => entry.conn.close(), 100);
          this.hostConnections.delete(peerId);
        }
      }
    }

    const nextSeats = this.hostState.seats.map((s) =>
      s.seatIndex === seatIndex
        ? {
            ...s,
            playerId: null,
            nickname: '',
            isBot: false,
            isHost: false,
            connected: false,
            cardCount: 0,
          }
        : s
    );

    this.hostState = {
      ...this.hostState,
      seats: nextSeats,
      lastActivityAt: Date.now(),
    };
    this.broadcastHostState();
  }

  public replaceDisconnectedWithBot(seatIndex: number): void {
    if (this.role !== 'host' || !this.hostState || this.hostState.phase !== 'PLAYING') return;
    const seat = this.hostState.seats[seatIndex];
    if (!seat || seat.isBot || seat.connected || !seat.playerId) return;

    const nextSeats = this.hostState.seats.map((s) =>
      s.seatIndex === seatIndex
        ? {
            ...s,
            isBot: true,
            connected: true,
            nickname: `${s.nickname} (Bot)`,
          }
        : s
    );

    this.hostState = {
      ...this.hostState,
      seats: nextSeats,
      lastActivityAt: Date.now(),
    };
    this.broadcastHostState();
    this.scheduleBotIfNeeded();
  }

  private hostSwitchSeat(playerId: string, targetSeatIndex: number): void {
    if (!this.hostState || this.hostState.phase !== 'LOBBY') return;
    const fromSeat = this.hostState.seats.find((s) => s.playerId === playerId);
    const toSeat = this.hostState.seats[targetSeatIndex];
    if (!fromSeat || !toSeat || fromSeat.seatIndex === toSeat.seatIndex) return;

    // Allow moving into an empty seat or swapping with a bot
    if (toSeat.playerId !== null && !toSeat.isBot) return;

    const nextSeats = this.hostState.seats.map((s) => {
      if (s.seatIndex === targetSeatIndex) {
        return {
          ...s,
          playerId: fromSeat.playerId,
          nickname: fromSeat.nickname,
          isBot: fromSeat.isBot,
          isHost: fromSeat.isHost,
          connected: fromSeat.connected,
        };
      }
      if (s.seatIndex === fromSeat.seatIndex) {
        return {
          ...s,
          playerId: toSeat.playerId,
          nickname: toSeat.nickname,
          isBot: toSeat.isBot,
          isHost: toSeat.isHost,
          connected: toSeat.connected,
        };
      }
      return s;
    });

    this.hostState = {
      ...this.hostState,
      seats: nextSeats,
      lastActivityAt: Date.now(),
    };
    this.broadcastHostState();
  }

  public startRoomGame(): void {
    if (this.role !== 'host' || !this.hostState) return;
    const res = startGame(this.hostState);
    if (res.error) {
      this.callbacks.onError(res.error);
      return;
    }
    if (res.state) {
      this.hostState = res.state;
      this.broadcastHostState();
      this.scheduleBotIfNeeded();
    }
  }

  public returnToLobby(): void {
    if (this.role !== 'host' || !this.hostState) return;
    this.clearBotTimer();
    this.hostState = {
      ...this.hostState,
      phase: 'LOBBY',
      turnDeadline: null,
      winnerTeamId: null,
      sequences: [],
      lastMove: null,
      lastEvent: null,
      lastActivityAt: Date.now(),
      seats: this.hostState.seats.map((s) => ({ ...s, cardCount: 0 })),
    };
    this.broadcastHostState();
  }

  /**
   * Host-only Cancel Room button handler.
   */
  public cancelRoom(reason = 'The host cancelled the room.'): void {
    if (this.role !== 'host') return;
    const msg: HostToGuestMessage = { type: 'ROOM_CANCELLED', reason };
    for (const entry of this.hostConnections.values()) {
      try {
        entry.conn.send(msg);
      } catch {
        // ignore
      }
    }
    window.setTimeout(() => {
      this.destroy();
      this.callbacks.onRoomClosed(reason);
    }, 80);
  }

  /**
   * Guest leaves voluntarily without cancelling the host's room.
   */
  public leaveRoomAsGuest(): void {
    if (this.role !== 'guest') return;
    if (this.guestConnection && this.guestConnection.open) {
      try {
        this.guestConnection.send({
          type: 'LEAVE_ROOM',
          playerId: this.myPlayerId,
        } as GuestToHostMessage);
      } catch {
        // ignore
      }
    }
    this.destroy();
    this.callbacks.onRoomClosed('You left the room.');
  }

  // ===== Shared Player Actions (Host executes directly; Guest sends over PeerJS) =====

  public switchSeat(targetSeatIndex: number): void {
    if (this.role === 'host') {
      this.hostSwitchSeat(this.myPlayerId, targetSeatIndex);
    } else if (this.role === 'guest' && this.guestConnection?.open) {
      this.guestConnection.send({
        type: 'SWITCH_SEAT',
        playerId: this.myPlayerId,
        targetSeatIndex,
      } as GuestToHostMessage);
    }
  }

  public playCard(cardId: string, row: number, col: number): void {
    if (this.role === 'host' && this.hostState) {
      const res = playCardMove(this.hostState, this.myPlayerId, cardId, row, col);
      if (res.error) {
        this.callbacks.onError(res.error);
        return;
      }
      if (res.state) {
        this.hostState = res.state;
        this.broadcastHostState();
        this.scheduleBotIfNeeded();
      }
    } else if (this.role === 'guest' && this.guestConnection?.open) {
      this.guestConnection.send({
        type: 'PLAY_CARD',
        playerId: this.myPlayerId,
        cardId,
        row,
        col,
      } as GuestToHostMessage);
    }
  }

  public pickCard(): void {
    if (this.role === 'host' && this.hostState) {
      const res = pickCardInManualMode(this.hostState, this.myPlayerId);
      if (res.error) {
        this.callbacks.onError(res.error);
        return;
      }
      if (res.state) {
        this.hostState = res.state;
        this.broadcastHostState();
        this.scheduleBotIfNeeded();
      }
    } else if (this.role === 'guest' && this.guestConnection?.open) {
      this.guestConnection.send({
        type: 'PICK_CARD',
        playerId: this.myPlayerId,
      } as GuestToHostMessage);
    }
  }

  public endTurn(): void {
    if (this.role === 'host' && this.hostState) {
      const res = endTurnInManualMode(this.hostState, this.myPlayerId);
      if (res.error) {
        this.callbacks.onError(res.error);
        return;
      }
      if (res.state) {
        this.hostState = res.state;
        this.broadcastHostState();
        this.scheduleBotIfNeeded();
      }
    } else if (this.role === 'guest' && this.guestConnection?.open) {
      this.guestConnection.send({
        type: 'END_TURN',
        playerId: this.myPlayerId,
      } as GuestToHostMessage);
    }
  }

  public replaceDeadCard(cardId: string): void {
    if (this.role === 'host' && this.hostState) {
      const res = replaceDeadCardManually(this.hostState, this.myPlayerId, cardId);
      if (res.error) {
        this.callbacks.onError(res.error);
        return;
      }
      if (res.state) {
        this.hostState = res.state;
        this.broadcastHostState();
      }
    } else if (this.role === 'guest' && this.guestConnection?.open) {
      this.guestConnection.send({
        type: 'REPLACE_DEAD_CARD',
        playerId: this.myPlayerId,
        cardId,
      } as GuestToHostMessage);
    }
  }

  // ===== Host Timers, Inactivity Auto-Clear, and Bot Scheduling =====

  private startHostLoops(): void {
    if (this.tickIntervalId !== null) window.clearInterval(this.tickIntervalId);

    this.tickIntervalId = window.setInterval(() => {
      if (this.role !== 'host' || !this.hostState) return;
      const now = Date.now();

      // 15-minute inactivity auto-clear
      if (now - this.hostState.lastActivityAt >= INACTIVITY_TIMEOUT_MS) {
        const reason = 'Room automatically closed after 15 minutes of inactivity.';
        const msg: HostToGuestMessage = { type: 'ROOM_EXPIRED', reason };
        for (const entry of this.hostConnections.values()) {
          try {
            entry.conn.send(msg);
          } catch {
            // ignore
          }
        }
        this.destroy();
        this.callbacks.onRoomClosed(reason);
        return;
      }

      // Turn timer enforcement
      if (
        this.hostState.phase === 'PLAYING' &&
        this.hostState.turnDeadline !== null &&
        now >= this.hostState.turnDeadline
      ) {
        this.hostState = handleTurnTimeout(this.hostState);
        this.broadcastHostState();
        this.scheduleBotIfNeeded();
      }
    }, 500);
  }

  private clearBotTimer(): void {
    if (this.botTimeoutId !== null) {
      window.clearTimeout(this.botTimeoutId);
      this.botTimeoutId = null;
    }
  }

  private scheduleBotIfNeeded(): void {
    this.clearBotTimer();
    if (this.role !== 'host' || !this.hostState || this.hostState.phase !== 'PLAYING') {
      return;
    }

    const currentSeat = this.hostState.seats[this.hostState.currentTurnSeatIndex];
    if (!currentSeat || !currentSeat.isBot || !currentSeat.playerId) return;

    const delay =
      this.hostState.turnSubPhase === 'AWAITING_DRAW'
        ? 550
        : 780 + Math.floor(Math.random() * 420);

    this.botTimeoutId = window.setTimeout(() => {
      if (this.role !== 'host' || !this.hostState || this.hostState.phase !== 'PLAYING') {
        return;
      }
      const seat = this.hostState.seats[this.hostState.currentTurnSeatIndex];
      if (!seat || !seat.isBot || !seat.playerId) return;

      const decision = chooseBotDecision(this.hostState);

      if (decision.action === 'REPLACE_DEAD') {
        const res = replaceDeadCardManually(this.hostState, seat.playerId, decision.cardId);
        if (res.state) {
          this.hostState = res.state;
          this.broadcastHostState();
          this.scheduleBotIfNeeded();
        }
      } else if (decision.action === 'PLAY') {
        const res = playCardMove(
          this.hostState,
          seat.playerId,
          decision.cardId,
          decision.row,
          decision.col
        );
        if (res.state) {
          this.hostState = res.state;
          this.broadcastHostState();
          this.scheduleBotIfNeeded();
        }
      } else if (decision.action === 'PICK_CARD') {
        const res = pickCardInManualMode(this.hostState, seat.playerId);
        if (res.state) {
          this.hostState = res.state;
          this.broadcastHostState();
          this.scheduleBotIfNeeded();
        }
      } else if (decision.action === 'END_TURN') {
        const res = endTurnInManualMode(this.hostState, seat.playerId);
        if (res.state) {
          this.hostState = res.state;
          this.broadcastHostState();
          this.scheduleBotIfNeeded();
        }
      } else {
        // Rare case: bot only has One-Eyed Jacks with no removable opponent chips
        this.hostState = handleTurnTimeout(this.hostState);
        this.broadcastHostState();
        this.scheduleBotIfNeeded();
      }
    }, delay);
  }

  private emitHostStateToSelf(): void {
    if (!this.hostState) return;
    this.callbacks.onStateUpdate(sanitizeStateForPlayer(this.hostState, this.myPlayerId));
  }

  private broadcastHostState(): void {
    if (!this.hostState) return;
    this.emitHostStateToSelf();

    for (const entry of this.hostConnections.values()) {
      if (entry.playerId && entry.conn.open) {
        const sanitized = sanitizeStateForPlayer(this.hostState, entry.playerId);
        const msg: HostToGuestMessage = {
          type: 'STATE_SYNC',
          state: sanitized,
        };
        try {
          entry.conn.send(msg);
        } catch {
          // ignore transient send error
        }
      }
    }
  }

  public destroy(): void {
    this.clearBotTimer();
    if (this.tickIntervalId !== null) {
      window.clearInterval(this.tickIntervalId);
      this.tickIntervalId = null;
    }
    for (const entry of this.hostConnections.values()) {
      try {
        entry.conn.close();
      } catch {
        // ignore
      }
    }
    this.hostConnections.clear();

    if (this.guestConnection) {
      try {
        this.guestConnection.close();
      } catch {
        // ignore
      }
      this.guestConnection = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    this.hostState = null;
    this.role = 'idle';
  }
}
