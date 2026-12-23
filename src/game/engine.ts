import {
  createDoubleDeck,
  createInitialBoard,
  formatCardLabel,
  isJack,
  isOneEyedJack,
  isTwoEyedJack,
  shuffleCards,
} from './boardLayout';
import {
  AuthoritativeRoomState,
  BoardCell,
  Card,
  ClientRoomState,
  CompletedSequence,
  GAME_MODES,
  GameEventBanner,
  PlayerSeat,
  RoomSettings,
  TEAM_META,
  TeamId,
} from './types';

export const DEFAULT_SETTINGS: RoomSettings = {
  mode: '2p-solo',
  drawMode: 'auto',
  deadCardMode: 'auto',
  turnTimerSeconds: 45,
  showHints: false, // OFF by default, only set by host
};

export const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes

const BOT_NAMES = [
  'Sunny Bot',
  'Milo Bot',
  'Pip Bot',
  'Clover Bot',
  'Ziggy Bot',
  'Maple Bot',
];

export function createSeatsForMode(
  modeId: RoomSettings['mode'],
  existingSeats?: PlayerSeat[]
): PlayerSeat[] {
  const config = GAME_MODES[modeId];
  const seats: PlayerSeat[] = [];

  for (let i = 0; i < config.seatCount; i++) {
    seats.push({
      seatIndex: i,
      teamId: config.seatTeams[i],
      playerId: null,
      nickname: '',
      isBot: false,
      isHost: false,
      connected: false,
      cardCount: 0,
    });
  }

  if (existingSeats) {
    // Re-seat host first at seat 0, then remaining humans, then bots if space allows
    const host = existingSeats.find((s) => s.isHost && s.playerId);
    const humans = existingSeats.filter((s) => !s.isHost && !s.isBot && s.playerId);
    const bots = existingSeats.filter((s) => s.isBot && s.playerId);

    const ordered = [
      ...(host ? [host] : []),
      ...humans,
      ...bots,
    ];

    ordered.forEach((p, idx) => {
      if (idx < seats.length) {
        seats[idx] = {
          ...seats[idx],
          playerId: p.playerId,
          nickname: p.nickname,
          isBot: p.isBot,
          isHost: p.isHost,
          connected: p.connected,
          cardCount: 0,
        };
      }
    });
  }

  return seats;
}

export function createInitialRoomState(
  roomCode: string,
  hostPlayerId: string,
  hostNickname: string,
  settings: RoomSettings = DEFAULT_SETTINGS
): AuthoritativeRoomState {
  const now = Date.now();
  const seats = createSeatsForMode(settings.mode);
  seats[0] = {
    ...seats[0],
    playerId: hostPlayerId,
    nickname: hostNickname.trim() || 'Host',
    isHost: true,
    isBot: false,
    connected: true,
    cardCount: 0,
  };

  return {
    roomCode,
    phase: 'LOBBY',
    settings: { ...settings },
    seats,
    board: createInitialBoard(),
    deck: [],
    discardPile: [],
    hands: {},
    sequences: [],
    targetSequences: GAME_MODES[settings.mode].targetSequences,
    currentTurnSeatIndex: 0,
    turnSubPhase: 'PLAY_CARD',
    hasDrawnThisTurn: false,
    hasReplacedDeadCardThisTurn: false,
    turnDeadline: null,
    lastActivityAt: now,
    winnerTeamId: null,
    lastMove: null,
    lastEvent: null,
    eventCounter: 0,
    gameNumber: 0,
  };
}

export function nextBotName(seats: PlayerSeat[]): string {
  const used = new Set(seats.map((s) => s.nickname));
  for (const name of BOT_NAMES) {
    if (!used.has(name)) return name;
  }
  return `Bot ${seats.filter((s) => s.isBot).length + 1}`;
}

export function isCardDead(cardCode: string, board: BoardCell[][]): boolean {
  if (isJack(cardCode)) return false;
  let openMatchFound = false;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const cell = board[r][c];
      if (cell.cardCode === cardCode && cell.chipTeam === null) {
        openMatchFound = true;
        break;
      }
    }
    if (openMatchFound) break;
  }
  return !openMatchFound;
}

export function getValidTargetCells(
  cardCode: string,
  teamId: TeamId,
  board: BoardCell[][]
): Array<{ row: number; col: number }> {
  const targets: Array<{ row: number; col: number }> = [];

  if (isTwoEyedJack(cardCode)) {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const cell = board[r][c];
        if (!cell.isFreeCorner && cell.chipTeam === null) {
          targets.push({ row: r, col: c });
        }
      }
    }
    return targets;
  }

  if (isOneEyedJack(cardCode)) {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const cell = board[r][c];
        if (
          !cell.isFreeCorner &&
          cell.chipTeam !== null &&
          cell.chipTeam !== teamId &&
          cell.lockedByTeam === null
        ) {
          targets.push({ row: r, col: c });
        }
      }
    }
    return targets;
  }

  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const cell = board[r][c];
      if (cell.cardCode === cardCode && cell.chipTeam === null) {
        targets.push({ row: r, col: c });
      }
    }
  }
  return targets;
}

function drawFromDeck(
  deck: Card[],
  discardPile: Card[]
): { card: Card | null; deck: Card[]; discardPile: Card[] } {
  let workingDeck = [...deck];
  let workingDiscard = [...discardPile];

  if (workingDeck.length === 0 && workingDiscard.length > 0) {
    workingDeck = shuffleCards(workingDiscard);
    workingDiscard = [];
  }

  if (workingDeck.length === 0) {
    return { card: null, deck: workingDeck, discardPile: workingDiscard };
  }

  const card = workingDeck.pop()!;
  return { card, deck: workingDeck, discardPile: workingDiscard };
}

/**
 * Checks for any newly completed 5-in-a-row sequences for teamId.
 * Authentic Sequence rule: a new sequence may share at most 1 chip
 * (or free corner) with existing completed sequences of the same team.
 */
export function detectNewSequences(
  board: BoardCell[][],
  teamId: TeamId,
  existingSequences: CompletedSequence[]
): {
  newSequences: CompletedSequence[];
  updatedBoard: BoardCell[][];
} {
  const nextBoard = board.map((row) => row.map((cell) => ({ ...cell })));
  const teamSequences = existingSequences.filter((s) => s.teamId === teamId);
  const newSequences: CompletedSequence[] = [];

  const usedCells = new Set<string>();
  for (const seq of teamSequences) {
    for (const pt of seq.cells) {
      usedCells.add(`${pt.row},${pt.col}`);
    }
  }

  const directions: Array<[number, number]> = [
    [0, 1], // horizontal
    [1, 0], // vertical
    [1, 1], // diagonal down-right
    [1, -1], // diagonal down-left
  ];

  for (const [dr, dc] of directions) {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const endR = r + dr * 4;
        const endC = c + dc * 4;
        if (endR < 0 || endR >= 10 || endC < 0 || endC >= 10) continue;

        const windowCells: Array<{ row: number; col: number }> = [];
        let allMatch = true;
        let overlapCount = 0;

        for (let step = 0; step < 5; step++) {
          const cr = r + dr * step;
          const cc = c + dc * step;
          const cell = nextBoard[cr][cc];
          if (!cell.isFreeCorner && cell.chipTeam !== teamId) {
            allMatch = false;
            break;
          }
          if (usedCells.has(`${cr},${cc}`)) {
            overlapCount++;
          }
          windowCells.push({ row: cr, col: cc });
        }

        if (!allMatch) continue;
        // Official rule: at most 1 cell may overlap an already-scored sequence of the same team
        if (overlapCount > 1) continue;

        const seqId = `seq-${teamId}-${existingSequences.length + newSequences.length + 1}`;
        newSequences.push({
          id: seqId,
          teamId,
          cells: windowCells,
        });

        for (const pt of windowCells) {
          usedCells.add(`${pt.row},${pt.col}`);
          if (!nextBoard[pt.row][pt.col].isFreeCorner) {
            nextBoard[pt.row][pt.col].lockedByTeam = teamId;
          }
        }
      }
    }
  }

  return { newSequences, updatedBoard: nextBoard };
}

function makeDeadline(timerSeconds: RoomSettings['turnTimerSeconds']): number | null {
  return timerSeconds > 0 ? Date.now() + timerSeconds * 1000 : null;
}

function pushEvent(
  state: AuthoritativeRoomState,
  message: string,
  kind: GameEventBanner['kind'],
  soundHint?: GameEventBanner['soundHint']
): AuthoritativeRoomState {
  const nextCounter = state.eventCounter + 1;
  return {
    ...state,
    eventCounter: nextCounter,
    lastEvent: {
      id: nextCounter,
      message,
      kind,
      soundHint,
    },
  };
}

function syncSeatCardCounts(state: AuthoritativeRoomState): AuthoritativeRoomState {
  return {
    ...state,
    seats: state.seats.map((seat) => ({
      ...seat,
      cardCount: seat.playerId ? (state.hands[seat.playerId]?.length ?? 0) : 0,
    })),
  };
}

/**
 * In Automatic Dead Card mode, replaces any dead cards in the active player's hand.
 */
function autoReplaceDeadCardsForCurrentPlayer(
  state: AuthoritativeRoomState
): AuthoritativeRoomState {
  if (state.phase !== 'PLAYING' || state.settings.deadCardMode !== 'auto') {
    return state;
  }

  const currentSeat = state.seats[state.currentTurnSeatIndex];
  if (!currentSeat?.playerId) return state;

  let hand = [...(state.hands[currentSeat.playerId] ?? [])];
  let deck = [...state.deck];
  let discardPile = [...state.discardPile];
  const replacedLabels: string[] = [];

  // Loop with safety cap to handle drawing another dead card
  let safety = 0;
  let foundDead = true;
  while (foundDead && safety < 10) {
    foundDead = false;
    safety++;
    for (let i = 0; i < hand.length; i++) {
      if (isCardDead(hand[i].code, state.board)) {
        const deadCard = hand[i];
        discardPile.push(deadCard);
        replacedLabels.push(formatCardLabel(deadCard.code));
        const drawn = drawFromDeck(deck, discardPile);
        deck = drawn.deck;
        discardPile = drawn.discardPile;
        if (drawn.card) {
          hand[i] = drawn.card;
        } else {
          hand.splice(i, 1);
        }
        foundDead = true;
        break;
      }
    }
  }

  if (replacedLabels.length === 0) return state;

  let nextState: AuthoritativeRoomState = {
    ...state,
    deck,
    discardPile,
    hands: {
      ...state.hands,
      [currentSeat.playerId]: hand,
    },
  };
  nextState = syncSeatCardCounts(nextState);
  nextState = pushEvent(
    nextState,
    `${currentSeat.nickname} auto-replaced dead card ${replacedLabels.join(', ')}`,
    'info',
    'dead'
  );
  return nextState;
}

export function startGame(state: AuthoritativeRoomState): {
  state?: AuthoritativeRoomState;
  error?: string;
} {
  const filledSeats = state.seats.filter((s) => s.playerId !== null);
  if (filledSeats.length < state.seats.length) {
    return {
      error: `Fill all ${state.seats.length} seats (invite players or add bots) to start.`,
    };
  }

  const modeCfg = GAME_MODES[state.settings.mode];
  let deck = createDoubleDeck();
  const hands: Record<string, Card[]> = {};

  for (const seat of state.seats) {
    if (!seat.playerId) continue;
    const playerHand: Card[] = [];
    for (let c = 0; c < modeCfg.handSize; c++) {
      const card = deck.pop();
      if (card) playerHand.push(card);
    }
    hands[seat.playerId] = playerHand;
  }

  const now = Date.now();
  let nextState: AuthoritativeRoomState = {
    ...state,
    phase: 'PLAYING',
    board: createInitialBoard(),
    deck,
    discardPile: [],
    hands,
    sequences: [],
    targetSequences: modeCfg.targetSequences,
    currentTurnSeatIndex: 0,
    turnSubPhase: 'PLAY_CARD',
    hasDrawnThisTurn: false,
    hasReplacedDeadCardThisTurn: false,
    turnDeadline: makeDeadline(state.settings.turnTimerSeconds),
    lastActivityAt: now,
    winnerTeamId: null,
    lastMove: null,
    gameNumber: state.gameNumber + 1,
  };

  nextState = syncSeatCardCounts(nextState);
  nextState = pushEvent(
    nextState,
    `Game started! ${nextState.seats[0].nickname}'s turn.`,
    'info',
    'draw'
  );
  nextState = autoReplaceDeadCardsForCurrentPlayer(nextState);

  return { state: nextState };
}

function advanceTurn(
  state: AuthoritativeRoomState,
  eventMsg?: string,
  eventKind: GameEventBanner['kind'] = 'info',
  soundHint?: GameEventBanner['soundHint']
): AuthoritativeRoomState {
  const nextIndex = (state.currentTurnSeatIndex + 1) % state.seats.length;
  let nextState: AuthoritativeRoomState = {
    ...state,
    currentTurnSeatIndex: nextIndex,
    turnSubPhase: 'PLAY_CARD',
    hasDrawnThisTurn: false,
    hasReplacedDeadCardThisTurn: false,
    turnDeadline: makeDeadline(state.settings.turnTimerSeconds),
    lastActivityAt: Date.now(),
  };

  nextState = syncSeatCardCounts(nextState);
  if (eventMsg) {
    nextState = pushEvent(nextState, eventMsg, eventKind, soundHint);
  }
  nextState = autoReplaceDeadCardsForCurrentPlayer(nextState);

  // Check if all players have 0 cards left (rare stalemate after deck exhausted)
  const totalCardsRemaining = Object.values(nextState.hands).reduce(
    (sum, h) => sum + h.length,
    0
  );
  if (totalCardsRemaining === 0 && nextState.deck.length === 0) {
    // Award win to team with most sequences, or team 0 on tie
    const counts = new Map<TeamId, number>([
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
    for (const seq of nextState.sequences) {
      counts.set(seq.teamId, (counts.get(seq.teamId) ?? 0) + 1);
    }
    let bestTeam: TeamId = 0;
    let bestScore = -1;
    for (const [tid, sc] of counts.entries()) {
      if (sc > bestScore) {
        bestScore = sc;
        bestTeam = tid;
      }
    }
    nextState = {
      ...nextState,
      phase: 'FINISHED',
      winnerTeamId: bestTeam,
      turnDeadline: null,
    };
    nextState = pushEvent(
      nextState,
      `No cards left — ${TEAM_META[bestTeam].name} wins on tiebreaker!`,
      'win',
      'win'
    );
  }

  return nextState;
}

export function playCardMove(
  state: AuthoritativeRoomState,
  playerId: string,
  cardId: string,
  row: number,
  col: number
): { state?: AuthoritativeRoomState; error?: string } {
  if (state.phase !== 'PLAYING') {
    return { error: 'Game is not currently active.' };
  }

  const currentSeat = state.seats[state.currentTurnSeatIndex];
  if (!currentSeat || currentSeat.playerId !== playerId) {
    return { error: 'It is not your turn.' };
  }

  if (state.turnSubPhase !== 'PLAY_CARD') {
    return { error: 'You already played a card this turn. Pick a card or end your turn.' };
  }

  const hand = state.hands[playerId] ?? [];
  const cardIdx = hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { error: 'Card not found in your hand.' };
  }

  const card = hand[cardIdx];
  const validCells = getValidTargetCells(card.code, currentSeat.teamId, state.board);
  const isTargetValid = validCells.some((pt) => pt.row === row && pt.col === col);
  if (!isTargetValid) {
    if (isOneEyedJack(card.code)) {
      return { error: 'One-Eyed Jacks can only remove an unlocked opponent chip.' };
    }
    if (isTwoEyedJack(card.code)) {
      return { error: 'Two-Eyed Jacks must be placed on an open board space.' };
    }
    return { error: 'That space does not match the selected card or is already taken.' };
  }

  // Apply board mutation
  let nextBoard = state.board.map((r) => r.map((cell) => ({ ...cell })));
  const isRemoval = isOneEyedJack(card.code);

  if (isRemoval) {
    nextBoard[row][col].chipTeam = null;
  } else {
    nextBoard[row][col].chipTeam = currentSeat.teamId;
  }

  // Remove played card from hand and add to discard
  const nextHand = [...hand];
  nextHand.splice(cardIdx, 1);
  let nextDeck = [...state.deck];
  let nextDiscard = [...state.discardPile, card];

  // Detect new sequences if chip was placed
  let nextSequences = [...state.sequences];
  let newlyScoredCount = 0;
  if (!isRemoval) {
    const seqResult = detectNewSequences(nextBoard, currentSeat.teamId, nextSequences);
    if (seqResult.newSequences.length > 0) {
      nextBoard = seqResult.updatedBoard;
      nextSequences = [...nextSequences, ...seqResult.newSequences];
      newlyScoredCount = seqResult.newSequences.length;
    }
  }

  const teamSeqCount = nextSequences.filter((s) => s.teamId === currentSeat.teamId).length;
  const didWin = teamSeqCount >= state.targetSequences;

  let nextState: AuthoritativeRoomState = {
    ...state,
    board: nextBoard,
    deck: nextDeck,
    discardPile: nextDiscard,
    hands: {
      ...state.hands,
      [playerId]: nextHand,
    },
    sequences: nextSequences,
    lastActivityAt: Date.now(),
    lastMove: {
      playerId,
      playerName: currentSeat.nickname,
      teamId: currentSeat.teamId,
      cardCode: card.code,
      row,
      col,
      action: isRemoval ? 'remove' : 'place',
      timestamp: Date.now(),
    },
  };

  if (didWin) {
    const winnerLabel = GAME_MODES[state.settings.mode].isTeamMode
      ? `${TEAM_META[currentSeat.teamId].name} Team`
      : currentSeat.nickname;
    nextState = {
      ...nextState,
      phase: 'FINISHED',
      winnerTeamId: currentSeat.teamId,
      turnDeadline: null,
    };
    nextState = syncSeatCardCounts(nextState);
    nextState = pushEvent(
      nextState,
      `${winnerLabel} completed ${teamSeqCount} ${teamSeqCount === 1 ? 'sequence' : 'sequences'} and won the game!`,
      'win',
      'win'
    );
    return { state: nextState };
  }

  const actionSummary = isRemoval
    ? `${currentSeat.nickname} removed a chip with ${formatCardLabel(card.code)}`
    : newlyScoredCount > 0
      ? `${currentSeat.nickname} completed a Sequence!`
      : `${currentSeat.nickname} played ${formatCardLabel(card.code)}`;

  // Automatic vs Manual Card Draw
  if (state.settings.drawMode === 'auto') {
    const drawn = drawFromDeck(nextState.deck, nextState.discardPile);
    nextState.deck = drawn.deck;
    nextState.discardPile = drawn.discardPile;
    if (drawn.card) {
      nextState.hands = {
        ...nextState.hands,
        [playerId]: [...nextHand, drawn.card],
      };
    }

    nextState = advanceTurn(
      nextState,
      actionSummary,
      newlyScoredCount > 0 ? 'sequence' : 'info',
      newlyScoredCount > 0 ? 'sequence' : isRemoval ? 'remove' : 'play'
    );
    return { state: nextState };
  }

  // Manual Card Draw mode: enter AWAITING_DRAW sub-phase so player can Pick Card and/or End Turn
  nextState = {
    ...nextState,
    turnSubPhase: 'AWAITING_DRAW',
    hasDrawnThisTurn: false,
  };
  nextState = syncSeatCardCounts(nextState);
  nextState = pushEvent(
    nextState,
    newlyScoredCount > 0
      ? `${currentSeat.nickname} completed a Sequence! Pick a card and end turn.`
      : `${actionSummary} — Pick a card or End Turn.`,
    newlyScoredCount > 0 ? 'sequence' : 'info',
    newlyScoredCount > 0 ? 'sequence' : isRemoval ? 'remove' : 'play'
  );
  return { state: nextState };
}

export function pickCardInManualMode(
  state: AuthoritativeRoomState,
  playerId: string
): { state?: AuthoritativeRoomState; error?: string } {
  if (state.phase !== 'PLAYING') return { error: 'Game is not active.' };
  const currentSeat = state.seats[state.currentTurnSeatIndex];
  if (!currentSeat || currentSeat.playerId !== playerId) {
    return { error: 'It is not your turn.' };
  }
  if (state.settings.drawMode !== 'manual' || state.turnSubPhase !== 'AWAITING_DRAW') {
    return { error: 'You must play a card before drawing.' };
  }
  if (state.hasDrawnThisTurn) {
    return { error: 'You already picked a replacement card this turn.' };
  }

  const drawn = drawFromDeck(state.deck, state.discardPile);
  const hand = [...(state.hands[playerId] ?? [])];
  if (drawn.card) {
    hand.push(drawn.card);
  }

  let nextState: AuthoritativeRoomState = {
    ...state,
    deck: drawn.deck,
    discardPile: drawn.discardPile,
    hands: {
      ...state.hands,
      [playerId]: hand,
    },
    hasDrawnThisTurn: true,
    lastActivityAt: Date.now(),
  };

  nextState = syncSeatCardCounts(nextState);
  nextState = pushEvent(
    nextState,
    drawn.card
      ? `${currentSeat.nickname} picked a replacement card.`
      : 'Deck is empty — click End Turn to continue.',
    'info',
    'draw'
  );
  return { state: nextState };
}

export function endTurnInManualMode(
  state: AuthoritativeRoomState,
  playerId: string
): { state?: AuthoritativeRoomState; error?: string } {
  if (state.phase !== 'PLAYING') return { error: 'Game is not active.' };
  const currentSeat = state.seats[state.currentTurnSeatIndex];
  if (!currentSeat || currentSeat.playerId !== playerId) {
    return { error: 'It is not your turn.' };
  }
  if (state.settings.drawMode !== 'manual' || state.turnSubPhase !== 'AWAITING_DRAW') {
    return { error: 'Play a card before ending your turn.' };
  }

  const forfeited = !state.hasDrawnThisTurn;
  const nextSeat =
    state.seats[(state.currentTurnSeatIndex + 1) % state.seats.length];

  const message = forfeited
    ? `${currentSeat.nickname} ended turn without picking a card (forfeited replacement). ${nextSeat.nickname}'s turn.`
    : `${nextSeat.nickname}'s turn.`;

  const nextState = advanceTurn(
    {
      ...state,
      lastMove: forfeited
        ? {
            playerId,
            playerName: currentSeat.nickname,
            teamId: currentSeat.teamId,
            cardCode: '',
            row: -1,
            col: -1,
            action: 'forfeit_draw',
            timestamp: Date.now(),
          }
        : state.lastMove,
    },
    message,
    forfeited ? 'warning' : 'info',
    forfeited ? 'timeout' : 'draw'
  );

  return { state: nextState };
}

export function replaceDeadCardManually(
  state: AuthoritativeRoomState,
  playerId: string,
  cardId: string
): { state?: AuthoritativeRoomState; error?: string } {
  if (state.phase !== 'PLAYING') return { error: 'Game is not active.' };
  const currentSeat = state.seats[state.currentTurnSeatIndex];
  if (!currentSeat || currentSeat.playerId !== playerId) {
    return { error: 'You can only replace a dead card on your own turn.' };
  }
  if (state.turnSubPhase !== 'PLAY_CARD') {
    return { error: 'Replace dead cards before playing your card for the turn.' };
  }
  if (state.hasReplacedDeadCardThisTurn) {
    return { error: 'You can replace one dead card per turn.' };
  }

  const hand = [...(state.hands[playerId] ?? [])];
  const idx = hand.findIndex((c) => c.id === cardId);
  if (idx === -1) return { error: 'Card not found in your hand.' };

  const card = hand[idx];
  if (!isCardDead(card.code, state.board)) {
    return { error: 'That card is still playable on the board.' };
  }

  const discardPile = [...state.discardPile, card];
  const drawn = drawFromDeck(state.deck, discardPile);
  if (drawn.card) {
    hand[idx] = drawn.card;
  } else {
    hand.splice(idx, 1);
  }

  let nextState: AuthoritativeRoomState = {
    ...state,
    deck: drawn.deck,
    discardPile: drawn.discardPile,
    hands: {
      ...state.hands,
      [playerId]: hand,
    },
    hasReplacedDeadCardThisTurn: true,
    lastActivityAt: Date.now(),
    lastMove: {
      playerId,
      playerName: currentSeat.nickname,
      teamId: currentSeat.teamId,
      cardCode: card.code,
      row: -1,
      col: -1,
      action: 'dead_replace',
      timestamp: Date.now(),
    },
  };

  nextState = syncSeatCardCounts(nextState);
  nextState = pushEvent(
    nextState,
    `${currentSeat.nickname} replaced dead card ${formatCardLabel(card.code)}.`,
    'info',
    'dead'
  );
  return { state: nextState };
}

export function handleTurnTimeout(
  state: AuthoritativeRoomState
): AuthoritativeRoomState {
  if (state.phase !== 'PLAYING') return state;
  const currentSeat = state.seats[state.currentTurnSeatIndex];
  if (!currentSeat) return state;

  const forfeited =
    state.settings.drawMode === 'manual' &&
    state.turnSubPhase === 'AWAITING_DRAW' &&
    !state.hasDrawnThisTurn;

  const msg = forfeited
    ? `${currentSeat.nickname} timed out without picking a card (replacement forfeited).`
    : `${currentSeat.nickname}'s turn timed out — advancing turn.`;

  return advanceTurn(
    {
      ...state,
      lastMove: {
        playerId: currentSeat.playerId ?? '',
        playerName: currentSeat.nickname,
        teamId: currentSeat.teamId,
        cardCode: '',
        row: -1,
        col: -1,
        action: forfeited ? 'forfeit_draw' : 'timeout',
        timestamp: Date.now(),
      },
    },
    msg,
    'warning',
    'timeout'
  );
}

/**
 * Produces a sanitized view of room state for a specific player,
 * keeping all other players' hands completely private.
 */
export function sanitizeStateForPlayer(
  state: AuthoritativeRoomState,
  playerId: string
): ClientRoomState {
  return {
    roomCode: state.roomCode,
    phase: state.phase,
    settings: { ...state.settings },
    seats: state.seats.map((s) => ({ ...s })),
    board: state.board,
    deckCount: state.deck.length,
    discardTop:
      state.discardPile.length > 0
        ? state.discardPile[state.discardPile.length - 1]
        : null,
    discardCount: state.discardPile.length,
    myHand: state.hands[playerId] ? [...state.hands[playerId]] : [],
    myPlayerId: playerId,
    sequences: state.sequences,
    targetSequences: state.targetSequences,
    currentTurnSeatIndex: state.currentTurnSeatIndex,
    turnSubPhase: state.turnSubPhase,
    hasDrawnThisTurn: state.hasDrawnThisTurn,
    hasReplacedDeadCardThisTurn: state.hasReplacedDeadCardThisTurn,
    turnDeadline: state.turnDeadline,
    lastActivityAt: state.lastActivityAt,
    winnerTeamId: state.winnerTeamId,
    lastMove: state.lastMove,
    lastEvent: state.lastEvent,
    gameNumber: state.gameNumber,
  };
}
