export type Suit = 'S' | 'H' | 'D' | 'C';

export type Rank =
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A';

export interface Card {
  id: string; // Unique instance ID across the 2 decks (e.g., "AS-1", "JC-2")
  code: string; // Rank + Suit (e.g., "AS", "10H", "JC")
  rank: Rank;
  suit: Suit;
}

export type TeamId = 0 | 1 | 2;

export type GameModeId = '2p-solo' | '3p-solo' | '4p-2v2' | '6p-3v3' | '6p-2v2v2';

export type DrawMode = 'auto' | 'manual';
export type DeadCardMode = 'auto' | 'manual';
export type TurnTimerSeconds = 0 | 30 | 45 | 60 | 90;

export interface RoomSettings {
  mode: GameModeId;
  drawMode: DrawMode;
  deadCardMode: DeadCardMode;
  turnTimerSeconds: TurnTimerSeconds;
  showHints: boolean; // Host-only toggle, OFF by default
}

export interface PlayerSeat {
  seatIndex: number;
  teamId: TeamId;
  playerId: string | null;
  nickname: string;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
  cardCount: number;
}

export interface BoardCell {
  row: number;
  col: number;
  cardCode: string; // "FREE" for 4 corners, else e.g. "2S", "10H"
  isFreeCorner: boolean;
  chipTeam: TeamId | null;
  lockedByTeam: TeamId | null;
}

export interface CompletedSequence {
  id: string;
  teamId: TeamId;
  cells: Array<{ row: number; col: number }>;
}

export type RoomPhase = 'LOBBY' | 'PLAYING' | 'FINISHED';
export type TurnSubPhase = 'PLAY_CARD' | 'AWAITING_DRAW';

export interface LastMoveInfo {
  playerId: string;
  playerName: string;
  teamId: TeamId;
  cardCode: string;
  row: number;
  col: number;
  action: 'place' | 'remove' | 'dead_replace' | 'forfeit_draw' | 'timeout';
  timestamp: number;
}

export interface GameEventBanner {
  id: number;
  message: string;
  kind: 'info' | 'sequence' | 'warning' | 'win';
  soundHint?:
    | 'play'
    | 'remove'
    | 'draw'
    | 'sequence'
    | 'win'
    | 'timeout'
    | 'dead';
}

export interface AuthoritativeRoomState {
  roomCode: string;
  phase: RoomPhase;
  settings: RoomSettings;
  seats: PlayerSeat[];
  board: BoardCell[][]; // 10x10
  deck: Card[];
  discardPile: Card[];
  hands: Record<string, Card[]>; // playerId -> Card[]
  sequences: CompletedSequence[];
  targetSequences: number;
  currentTurnSeatIndex: number;
  turnSubPhase: TurnSubPhase;
  hasDrawnThisTurn: boolean;
  hasReplacedDeadCardThisTurn: boolean;
  turnDeadline: number | null; // Epoch ms when turn expires
  lastActivityAt: number; // Epoch ms for 15-min auto-clear
  winnerTeamId: TeamId | null;
  lastMove: LastMoveInfo | null;
  lastEvent: GameEventBanner | null;
  eventCounter: number;
  gameNumber: number;
}

export interface ClientRoomState {
  roomCode: string;
  phase: RoomPhase;
  settings: RoomSettings;
  seats: PlayerSeat[];
  board: BoardCell[][];
  deckCount: number;
  discardTop: Card | null;
  discardCount: number;
  myHand: Card[];
  myPlayerId: string;
  sequences: CompletedSequence[];
  targetSequences: number;
  currentTurnSeatIndex: number;
  turnSubPhase: TurnSubPhase;
  hasDrawnThisTurn: boolean;
  hasReplacedDeadCardThisTurn: boolean;
  turnDeadline: number | null;
  lastActivityAt: number;
  winnerTeamId: TeamId | null;
  lastMove: LastMoveInfo | null;
  lastEvent: GameEventBanner | null;
  gameNumber: number;
}

export interface TeamMeta {
  id: TeamId;
  name: string;
  shortName: string;
  chipFill: string;
  chipBorder: string;
  chipRing: string;
  badgeBg: string;
  badgeText: string;
  lineColor: string;
  emblem: 'star' | 'diamond' | 'hexagon';
}

export const TEAM_META: Record<TeamId, TeamMeta> = {
  0: {
    id: 0,
    name: 'Emerald',
    shortName: 'Emerald',
    chipFill: '#10B981',
    chipBorder: '#047857',
    chipRing: '#A7F3D0',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-900',
    lineColor: '#34D399',
    emblem: 'star',
  },
  1: {
    id: 1,
    name: 'Coral',
    shortName: 'Coral',
    chipFill: '#EF4444',
    chipBorder: '#B91C1C',
    chipRing: '#FECACA',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-900',
    lineColor: '#FB7185',
    emblem: 'diamond',
  },
  2: {
    id: 2,
    name: 'Cobalt',
    shortName: 'Cobalt',
    chipFill: '#2563EB',
    chipBorder: '#1D4ED8',
    chipRing: '#BFDBFE',
    badgeBg: 'bg-blue-100',
    badgeText: 'text-blue-900',
    lineColor: '#60A5FA',
    emblem: 'hexagon',
  },
};

export interface ModeConfig {
  id: GameModeId;
  label: string;
  shortLabel: string;
  seatCount: number;
  teamCount: number;
  seatTeams: TeamId[];
  handSize: number;
  targetSequences: number;
  isTeamMode: boolean;
}

export const GAME_MODES: Record<GameModeId, ModeConfig> = {
  '2p-solo': {
    id: '2p-solo',
    label: '2 Players (Solo)',
    shortLabel: '2P Solo',
    seatCount: 2,
    teamCount: 2,
    seatTeams: [0, 1],
    handSize: 7,
    targetSequences: 2,
    isTeamMode: false,
  },
  '3p-solo': {
    id: '3p-solo',
    label: '3 Players (Solo)',
    shortLabel: '3P Solo',
    seatCount: 3,
    teamCount: 3,
    seatTeams: [0, 1, 2],
    handSize: 6,
    targetSequences: 1,
    isTeamMode: false,
  },
  '4p-2v2': {
    id: '4p-2v2',
    label: '4 Players (2v2 Teams)',
    shortLabel: '2v2 Teams',
    seatCount: 4,
    teamCount: 2,
    seatTeams: [0, 1, 0, 1],
    handSize: 6,
    targetSequences: 2,
    isTeamMode: true,
  },
  '6p-3v3': {
    id: '6p-3v3',
    label: '6 Players (3v3 Teams)',
    shortLabel: '3v3 Teams',
    seatCount: 6,
    teamCount: 2,
    seatTeams: [0, 1, 0, 1, 0, 1],
    handSize: 5,
    targetSequences: 2,
    isTeamMode: true,
  },
  '6p-2v2v2': {
    id: '6p-2v2v2',
    label: '6 Players (2v2v2 Teams)',
    shortLabel: '2v2v2 Teams',
    seatCount: 6,
    teamCount: 3,
    seatTeams: [0, 1, 2, 0, 1, 2],
    handSize: 5,
    targetSequences: 1,
    isTeamMode: true,
  },
};

export interface LeaderboardEntry {
  nickname: string;
  wins: number;
  gamesPlayed: number;
  sequencesCompleted: number;
  lastPlayedAt: number;
}

// PeerJS Wire Protocol
export type GuestToHostMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; nickname: string }
  | { type: 'PLAY_CARD'; playerId: string; cardId: string; row: number; col: number }
  | { type: 'PICK_CARD'; playerId: string }
  | { type: 'END_TURN'; playerId: string }
  | { type: 'REPLACE_DEAD_CARD'; playerId: string; cardId: string }
  | { type: 'SWITCH_SEAT'; playerId: string; targetSeatIndex: number }
  | { type: 'LEAVE_ROOM'; playerId: string };

export type HostToGuestMessage =
  | { type: 'STATE_SYNC'; state: ClientRoomState }
  | { type: 'ACTION_ERROR'; message: string }
  | { type: 'ROOM_CANCELLED'; reason: string }
  | { type: 'ROOM_EXPIRED'; reason: string }
  | { type: 'JOIN_REJECTED'; reason: string };
