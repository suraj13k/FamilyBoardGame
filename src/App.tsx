import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  BookOpen,
  Eye,
  EyeOff,
  Layers,
  LogOut,
  Type,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { GameBoard } from './components/GameBoard';
import { HowToPlayModal } from './components/HowToPlayModal';
import { LeaderboardView } from './components/LeaderboardView';
import { LobbyView } from './components/LobbyView';
import { PlayerHand } from './components/PlayerHand';
import { PlayingCard } from './components/PlayingCard';
import { PokerChip } from './components/PokerChip';
import { TurnTimerBar } from './components/TurnTimerBar';
import { VictoryOverlay } from './components/VictoryOverlay';
import { DEFAULT_SETTINGS, getValidTargetCells } from './game/engine';
import {
  ClientRoomState,
  GAME_MODES,
  LeaderboardEntry,
  RoomSettings,
  TEAM_META,
  TeamId,
} from './game/types';
import { PeerRoomManager } from './network/peerManager';
import {
  clearLeaderboard,
  loadLeaderboard,
  loadPlayerPrefs,
  recordGameToLeaderboard,
  savePlayerPrefs,
} from './storage/leaderboard';

type TopView = 'play' | 'leaderboard';

export default function App() {
  const initialPrefs = useMemo(() => loadPlayerPrefs(), []);
  const initialUrlRoom = useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('room') || '';
      return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    } catch {
      return '';
    }
  }, []);

  const [topView, setTopView] = useState<TopView>('play');
  const [rulesOpen, setRulesOpen] = useState(false);

  const [roomState, setRoomState] = useState<ClientRoomState | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<
    'idle' | 'connecting' | 'connected' | 'local-only'
  >('idle');

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [invalidShakeKey, setInvalidShakeKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    text: string;
    tone: 'info' | 'error' | 'success';
  } | null>(null);

  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [boldCardText, setBoldCardText] = useState<boolean>(
    initialPrefs.boldCardText
  );
  const [savedNickname, setSavedNickname] = useState<string>(
    initialPrefs.nickname
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    loadLeaderboard()
  );

  const managerRef = useRef<PeerRoomManager | null>(null);
  const lastEventIdRef = useRef<number>(0);
  const lastTurnKeyRef = useRef<string>('');
  const recordedGameNumberRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (text: string, tone: 'info' | 'error' | 'success' = 'info') => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3600);
    },
    []
  );

  useEffect(() => {
    const manager = new PeerRoomManager({
      onStateUpdate: (nextState) => {
        setRoomState(nextState);
      },
      onError: (msg) => {
        soundEngine.playError();
        showToast(msg, 'error');
      },
      onNotice: (msg) => {
        showToast(msg, 'info');
      },
      onRoomClosed: (reason) => {
        setRoomState(null);
        setIsHost(false);
        setConnectionStatus('idle');
        setSelectedCardId(null);
        showToast(reason, 'info');
      },
      onConnectionStatus: (status) => {
        setConnectionStatus(status);
      },
    });
    managerRef.current = manager;

    return () => {
      manager.destroy();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [showToast]);

  // Trigger audio cues, vibration, and leaderboard recording cleanly on authoritative state changes
  useEffect(() => {
    if (!roomState) {
      lastEventIdRef.current = 0;
      lastTurnKeyRef.current = '';
      return;
    }

    // Clear selected card if no longer in hand
    if (
      selectedCardId &&
      !roomState.myHand.some((c) => c.id === selectedCardId)
    ) {
      setSelectedCardId(null);
    }

    // Event sounds
    if (
      roomState.lastEvent &&
      roomState.lastEvent.id !== lastEventIdRef.current
    ) {
      lastEventIdRef.current = roomState.lastEvent.id;
      const hint = roomState.lastEvent.soundHint;
      if (hint === 'win') {
        soundEngine.playWin();
      } else if (hint === 'sequence') {
        soundEngine.playSequence();
        showToast(roomState.lastEvent.message, 'success');
      } else if (hint === 'remove') {
        soundEngine.playRemoveChip();
      } else if (hint === 'play') {
        soundEngine.playCard();
      } else if (hint === 'draw' || hint === 'dead') {
        soundEngine.playDrawCard();
      } else if (hint === 'timeout') {
        soundEngine.playError();
        showToast(roomState.lastEvent.message, 'info');
      }
    }

    // Turn alert chime when it becomes MY turn
    if (roomState.phase === 'PLAYING') {
      const activeSeat = roomState.seats[roomState.currentTurnSeatIndex];
      const turnKey = `${roomState.gameNumber}-${roomState.currentTurnSeatIndex}-${roomState.turnSubPhase}`;
      if (
        turnKey !== lastTurnKeyRef.current &&
        roomState.turnSubPhase === 'PLAY_CARD'
      ) {
        lastTurnKeyRef.current = turnKey;
        if (activeSeat?.playerId === roomState.myPlayerId) {
          soundEngine.playTurnAlert();
        }
      }
    }

    // Record completed game to localStorage Family Leaderboard once per game
    if (
      roomState.phase === 'FINISHED' &&
      roomState.winnerTeamId !== null &&
      roomState.gameNumber > 0 &&
      recordedGameNumberRef.current !== roomState.gameNumber
    ) {
      recordedGameNumberRef.current = roomState.gameNumber;
      const updated = recordGameToLeaderboard(
        roomState.seats,
        roomState.winnerTeamId,
        roomState.sequences
      );
      setLeaderboard(updated);
    }
  }, [roomState, selectedCardId, showToast]);

  const handleToggleMute = () => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
    if (!next) {
      soundEngine.unlock();
      soundEngine.playDrawCard();
    }
  };

  const handleToggleBoldText = () => {
    const next = !boldCardText;
    setBoldCardText(next);
    savePlayerPrefs({ boldCardText: next });
  };

  const handleCreateRoom = async (nickname: string, settings: RoomSettings) => {
    soundEngine.unlock();
    setSavedNickname(nickname);
    savePlayerPrefs({ nickname });
    setIsHost(true);
    setTopView('play');
    await managerRef.current?.createRoom(nickname, settings);
  };

  const handleJoinRoom = async (roomCode: string, nickname: string) => {
    soundEngine.unlock();
    setSavedNickname(nickname);
    savePlayerPrefs({ nickname });
    setIsHost(false);
    setTopView('play');
    try {
      await managerRef.current?.joinRoom(roomCode, nickname);
    } catch (err) {
      setConnectionStatus('idle');
      const message =
        err instanceof Error ? err.message : 'Unable to join room.';
      soundEngine.playError();
      showToast(message, 'error');
    }
  };

  const mySeat = useMemo(() => {
    if (!roomState) return null;
    return (
      roomState.seats.find((s) => s.playerId === roomState.myPlayerId) ?? null
    );
  }, [roomState]);

  const activeSeat = useMemo(() => {
    if (!roomState) return null;
    return roomState.seats[roomState.currentTurnSeatIndex] ?? null;
  }, [roomState]);

  const isMyTurn =
    roomState?.phase === 'PLAYING' &&
    activeSeat?.playerId === roomState.myPlayerId;

  const selectedCard = useMemo(() => {
    if (!roomState || !selectedCardId) return null;
    return roomState.myHand.find((c) => c.id === selectedCardId) ?? null;
  }, [roomState, selectedCardId]);

  const handleBoardCellClick = (row: number, col: number) => {
    soundEngine.unlock();
    if (!roomState || roomState.phase !== 'PLAYING') return;
    if (!isMyTurn) {
      showToast(`Wait for ${activeSeat?.nickname || 'the active player'}'s turn.`, 'info');
      return;
    }
    if (roomState.turnSubPhase !== 'PLAY_CARD') {
      showToast('Pick a card or end your turn to continue.', 'info');
      return;
    }
    if (!selectedCard || !mySeat) {
      showToast('Select a card from your hand first.', 'info');
      return;
    }

    const validCells = getValidTargetCells(
      selectedCard.code,
      mySeat.teamId,
      roomState.board
    );
    const valid = validCells.some((pt) => pt.row === row && pt.col === col);
    if (!valid) {
      soundEngine.playError();
      setInvalidShakeKey(`${row},${col},${Date.now()}`);
      window.setTimeout(() => setInvalidShakeKey(null), 320);
      return;
    }

    managerRef.current?.playCard(selectedCard.id, row, col);
    setSelectedCardId(null);
  };

  // =======================================================
  // ACTIVE TABLETOP GAME VIEW (PLAYING or FINISHED)
  // =======================================================
  if (
    roomState &&
    (roomState.phase === 'PLAYING' || roomState.phase === 'FINISHED') &&
    topView === 'play'
  ) {
    const modeCfg = GAME_MODES[roomState.settings.mode];
    const teamIds: TeamId[] =
      modeCfg.teamCount === 3 ? [0, 1, 2] : [0, 1];

    return (
      <div className="h-dvh w-dvw max-w-full flex flex-col overflow-hidden bg-[#F6F1E7]">
        {/* Compact Adaptive Game Top HUD Bar */}
        <header className="shrink-0 bg-white/95 border-b border-stone-200 px-2.5 sm:px-5 py-1.5 sm:py-2 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Brand + Turn Indicator */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="font-display font-extrabold text-base sm:text-lg tracking-tight text-stone-900 whitespace-nowrap shrink-0 hidden xl:inline">
              Family Board Game
            </span>

            {activeSeat && (
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <PokerChip teamId={activeSeat.teamId} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                    {isMyTurn
                      ? roomState.turnSubPhase === 'AWAITING_DRAW'
                        ? 'Your Turn — Pick / End'
                        : 'Your Turn'
                      : `${activeSeat.nickname}'s Turn`}
                  </p>
                  <p className="text-[11px] text-stone-500 hidden sm:block truncate">
                    Room {roomState.roomCode} · Goal: {roomState.targetSequences}{' '}
                    {roomState.targetSequences === 1 ? 'Sequence' : 'Sequences'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Center: Team Sequence Scores + Live Turn Timer */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="hidden lg:flex items-center gap-4 text-xs font-semibold text-stone-700">
              {teamIds.map((tid) => {
                const meta = TEAM_META[tid];
                const seqCount = roomState.sequences.filter(
                  (s) => s.teamId === tid
                ).length;
                const players = roomState.seats
                  .filter((s) => s.teamId === tid)
                  .map((s) => s.nickname)
                  .join(' & ');

                return (
                  <div
                    key={tid}
                    className="flex items-center gap-1.5 whitespace-nowrap"
                    title={players}
                  >
                    <PokerChip teamId={tid} size="sm" />
                    <span className="text-stone-600">{meta.shortName}</span>
                    <span className="font-mono-tabular font-bold text-stone-900">
                      {seqCount}/{roomState.targetSequences}
                    </span>
                  </div>
                );
              })}
            </div>

            <TurnTimerBar
              turnDeadline={roomState.turnDeadline}
              totalSeconds={roomState.settings.turnTimerSeconds}
              isMyTurn={isMyTurn}
            />
          </div>

          {/* Right: Utility Controls + Host-Only Cancel Room */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Bold Card Text Toggle (Personal) */}
            <button
              type="button"
              onClick={handleToggleBoldText}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                boldCardText
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white hover:bg-stone-100 text-stone-700 border-stone-300'
              }`}
              title="Toggle Bold Card Text for easier reading"
              aria-pressed={boldCardText}
            >
              <Type className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Bold</span>
            </button>

            {/* Valid-Cell Highlights & Jack Hints Toggle (Host-Only Editable) */}
            {isHost && (
              <button
                type="button"
                onClick={() =>
                  managerRef.current?.updateSettings({
                    showHints: !roomState.settings.showHints,
                  })
                }
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  roomState.settings.showHints
                    ? 'bg-amber-500 text-white border-amber-600'
                    : 'bg-white hover:bg-stone-100 text-stone-700 border-stone-300'
                }`}
                title="Host-only: Toggle valid-cell highlights and Jack hints"
                aria-pressed={roomState.settings.showHints}
              >
                {roomState.settings.showHints ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Hints</span>
              </button>
            )}

            {/* Sound Mute Toggle */}
            <button
              type="button"
              onClick={handleToggleMute}
              className="p-1.5 sm:p-2 rounded-lg bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 transition-colors cursor-pointer"
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-stone-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-700" />
              )}
            </button>

            {/* Rules */}
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="p-1.5 sm:p-2 rounded-lg bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 transition-colors cursor-pointer"
              title="How to Play"
              aria-label="How to Play"
            >
              <BookOpen className="w-4 h-4" />
            </button>

            {/* Host-Only Cancel Room vs Guest Leave */}
            {isHost ? (
              <button
                type="button"
                onClick={() => managerRef.current?.cancelRoom()}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Cancel room for all players"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Cancel Room</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => managerRef.current?.leaveRoomAsGuest()}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Leave Room"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Leave</span>
              </button>
            )}
          </div>
        </header>

        {/* Compact Mobile/Tablet Team Score & Deck Strip */}
        <div className="flex lg:hidden shrink-0 items-center justify-between gap-2 bg-[#FFFDF9] border-b border-stone-200/80 px-2.5 py-1 text-[11px] sm:text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            {teamIds.map((tid) => {
              const meta = TEAM_META[tid];
              const seqCount = roomState.sequences.filter(
                (s) => s.teamId === tid
              ).length;
              return (
                <div key={tid} className="flex items-center gap-1 whitespace-nowrap">
                  <PokerChip teamId={tid} size="sm" />
                  <span className="font-semibold text-stone-700">{meta.shortName}</span>
                  <span className="font-mono-tabular font-bold text-stone-900">
                    {seqCount}/{roomState.targetSequences}
                  </span>
                </div>
              );
            })}
          </div>
          <span className="font-mono-tabular text-stone-600 font-semibold whitespace-nowrap shrink-0">
            Deck {roomState.deckCount}
          </span>
        </div>

        {/* Main Play Workspace: Dynamic 10x10 Board + Compact Side Rail on Desktop */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Center Arena: Dynamically fills available screen space */}
          <div className="flex-1 min-w-0 min-h-0 relative flex items-center justify-center p-1 sm:p-2">
            <GameBoard
              board={roomState.board}
              sequences={roomState.sequences}
              selectedCard={selectedCard}
              myTeamId={mySeat?.teamId ?? null}
              isMyTurn={isMyTurn}
              canPlayCard={roomState.turnSubPhase === 'PLAY_CARD'}
              showHints={roomState.settings.showHints}
              boldCardText={boldCardText}
              lastMove={roomState.lastMove}
              onCellClick={handleBoardCellClick}
              invalidShakeKey={invalidShakeKey}
            />

            {/* Floating non-blocking toast notification */}
            {toast && (
              <div
                role="status"
                className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold shadow-lg border whitespace-nowrap max-w-[92%] truncate ${
                  toast.tone === 'error'
                    ? 'bg-rose-600 text-white border-rose-700'
                    : toast.tone === 'success'
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-stone-900/92 text-white border-stone-800'
                }`}
              >
                {toast.text}
              </div>
            )}
          </div>

          {/* Slim Right Side Rail (Desktop) for Deck, Discard, Turn Order & Score */}
          <aside className="hidden lg:flex lg:w-[232px] xl:w-[252px] shrink-0 flex-col justify-between bg-white/85 border-l border-stone-200/90 p-4 overflow-y-auto">
            <div className="space-y-4">
              {/* Deck & Last Played */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200/80">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-14 rounded-md bg-emerald-800 border-2 border-emerald-950/30 shadow-xs flex flex-col items-center justify-center text-white">
                    <Layers className="w-4 h-4 opacity-90" />
                    <span className="font-mono-tabular text-[11px] font-bold mt-0.5">
                      {roomState.deckCount}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-stone-800">Deck</p>
                    <p className="text-[11px] text-stone-500">
                      {roomState.settings.drawMode === 'manual'
                        ? 'Manual draw'
                        : 'Auto draw'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end">
                  {roomState.discardTop ? (
                    <PlayingCard
                      cardCode={roomState.discardTop.code}
                      variant="mini"
                      boldCardText={boldCardText}
                    />
                  ) : (
                    <div className="w-10 h-14 rounded-md border border-dashed border-stone-300 flex items-center justify-center text-[10px] text-stone-400">
                      Empty
                    </div>
                  )}
                  <span className="text-[10px] text-stone-500 mt-1">
                    Last played
                  </span>
                </div>
              </div>

              {/* Players & Turn Order */}
              <div>
                <h2 className="text-xs font-bold text-stone-500 mb-2">
                  Players &amp; Turn Order
                </h2>
                <ul className="space-y-1.5">
                  {roomState.seats.map((seat) => {
                    const active =
                      seat.seatIndex === roomState.currentTurnSeatIndex;
                    const me = seat.playerId === roomState.myPlayerId;
                    return (
                      <li
                        key={seat.seatIndex}
                        className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 border transition-colors ${
                          active
                            ? 'bg-amber-50 border-amber-300'
                            : 'bg-stone-50/70 border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PokerChip teamId={seat.teamId} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-stone-900 truncate">
                              {seat.nickname}
                              {me ? ' (You)' : ''}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              {seat.isBot
                                ? 'AI Bot'
                                : seat.connected
                                  ? `${seat.cardCount} cards`
                                  : 'Disconnected'}
                            </p>
                          </div>
                        </div>

                        {isHost && !seat.isBot && !seat.connected && (
                          <button
                            type="button"
                            onClick={() =>
                              managerRef.current?.replaceDisconnectedWithBot(
                                seat.seatIndex
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-950 text-[10px] font-bold shrink-0 cursor-pointer"
                            title="Let an AI bot take over this disconnected seat"
                          >
                            <Bot className="w-3 h-3" />
                            Bot
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            {/* Latest table event */}
            {roomState.lastEvent && (
              <div className="mt-4 pt-3 border-t border-stone-200/80">
                <p className="text-[11px] font-semibold text-stone-500">
                  Latest Move
                </p>
                <p className="text-xs text-stone-700 mt-0.5 leading-snug">
                  {roomState.lastEvent.message}
                </p>
              </div>
            )}
          </aside>
        </div>

        {/* Bottom Player Hand Rack */}
        <PlayerHand
          hand={roomState.myHand}
          board={roomState.board}
          selectedCardId={selectedCardId}
          onSelectCard={(cardId) => {
            soundEngine.unlock();
            setSelectedCardId((prev) => (prev === cardId ? null : cardId));
          }}
          isMyTurn={isMyTurn}
          turnSubPhase={roomState.turnSubPhase}
          drawMode={roomState.settings.drawMode}
          deadCardMode={roomState.settings.deadCardMode}
          hasDrawnThisTurn={roomState.hasDrawnThisTurn}
          hasReplacedDeadCardThisTurn={roomState.hasReplacedDeadCardThisTurn}
          showHints={roomState.settings.showHints}
          boldCardText={boldCardText}
          deckCount={roomState.deckCount}
          onPickCard={() => {
            soundEngine.unlock();
            managerRef.current?.pickCard();
          }}
          onEndTurn={() => {
            soundEngine.unlock();
            managerRef.current?.endTurn();
          }}
          onReplaceDeadCard={(cardId) => {
            soundEngine.unlock();
            managerRef.current?.replaceDeadCard(cardId);
            setSelectedCardId(null);
          }}
        />

        {/* Victory Celebration Modal + Confetti */}
        {roomState.phase === 'FINISHED' && (
          <VictoryOverlay
            roomState={roomState}
            isHost={isHost}
            onPlayAgain={() => managerRef.current?.startRoomGame()}
            onReturnToLobby={() => managerRef.current?.returnToLobby()}
            onViewLeaderboard={() => setTopView('leaderboard')}
          />
        )}

        <HowToPlayModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // =======================================================
  // HOME, LOBBY, OR LEADERBOARD VIEW (3-Zone Top Bar)
  // =======================================================
  return (
    <div className="min-h-dvh w-full overflow-x-hidden flex flex-col bg-[#F6F1E7] text-stone-900">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#FFFDF9]/95 backdrop-blur-xs border-b border-stone-200/90">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setTopView('play')}
            className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-stone-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Family Board Game
          </button>

          {/* Zone 2: Clean Single-Line Text Nav Links */}
          <nav className="flex items-center gap-5 sm:gap-7 text-sm font-semibold text-stone-600">
            <button
              type="button"
              onClick={() => setTopView('play')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                topView === 'play'
                  ? 'text-emerald-800 underline underline-offset-8 decoration-2'
                  : 'hover:text-stone-900'
              }`}
            >
              {roomState ? 'Game Room' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => setTopView('leaderboard')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                topView === 'leaderboard'
                  ? 'text-emerald-800 underline underline-offset-8 decoration-2'
                  : 'hover:text-stone-900'
              }`}
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="hover:text-stone-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Rules
            </button>
          </nav>

          {/* Zone 3: Single Primary Utility Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
            >
              {muted ? (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-stone-500" />
                  Sound Off
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                  Sound On
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Non-blocking status toast */}
      {toast && (
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div
            role="status"
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold border ${
              toast.tone === 'error'
                ? 'bg-rose-50 text-rose-800 border-rose-200'
                : toast.tone === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-amber-50 text-amber-950 border-amber-200'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      <div className="flex-1">
        {topView === 'leaderboard' ? (
          <LeaderboardView
            entries={leaderboard}
            onClear={() => {
              clearLeaderboard();
              setLeaderboard([]);
            }}
          />
        ) : (
          <LobbyView
            roomState={roomState}
            isHost={isHost}
            connectionStatus={connectionStatus}
            initialJoinCode={initialUrlRoom}
            savedNickname={savedNickname}
            defaultSettings={DEFAULT_SETTINGS}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onUpdateSettings={(partial) =>
              managerRef.current?.updateSettings(partial)
            }
            onAddBot={(seatIdx) => managerRef.current?.addBotToSeat(seatIdx)}
            onFillWithBots={() => managerRef.current?.fillEmptySeatsWithBots()}
            onRemoveSeat={(seatIdx) =>
              managerRef.current?.removeSeatOccupant(seatIdx)
            }
            onSwitchSeat={(seatIdx) => managerRef.current?.switchSeat(seatIdx)}
            onStartGame={() => managerRef.current?.startRoomGame()}
            onCancelRoom={() => managerRef.current?.cancelRoom()}
            onLeaveRoom={() => managerRef.current?.leaveRoomAsGuest()}
            onOpenRules={() => setRulesOpen(true)}
          />
        )}
      </div>

      <HowToPlayModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
