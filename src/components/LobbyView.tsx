import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Link2,
  Play,
  Plus,
  UserMinus,
  Users,
  XCircle,
} from 'lucide-react';
import heroTabletopImg from '../assets/images/family_game_night_hero_1798066581053.jpg';
import {
  ClientRoomState,
  DeadCardMode,
  DrawMode,
  GAME_MODES,
  GameModeId,
  RoomSettings,
  TEAM_META,
  TurnTimerSeconds,
} from '../game/types';
import { buildInviteLink } from '../network/peerManager';
import { PokerChip } from './PokerChip';

interface LobbyViewProps {
  roomState: ClientRoomState | null;
  isHost: boolean;
  connectionStatus: 'idle' | 'connecting' | 'connected' | 'local-only';
  initialJoinCode: string;
  savedNickname: string;
  defaultSettings: RoomSettings;
  onCreateRoom: (nickname: string, settings: RoomSettings) => void;
  onJoinRoom: (roomCode: string, nickname: string) => void;
  onUpdateSettings: (partial: Partial<RoomSettings>) => void;
  onAddBot: (seatIndex: number) => void;
  onFillWithBots: () => void;
  onRemoveSeat: (seatIndex: number) => void;
  onSwitchSeat: (seatIndex: number) => void;
  onStartGame: () => void;
  onCancelRoom: () => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

const MODE_LIST: GameModeId[] = [
  '2p-solo',
  '3p-solo',
  '4p-2v2',
  '6p-3v3',
  '6p-2v2v2',
];

const TIMER_OPTIONS: TurnTimerSeconds[] = [0, 30, 45, 60, 90];

export const LobbyView: React.FC<LobbyViewProps> = ({
  roomState,
  isHost,
  connectionStatus,
  initialJoinCode,
  savedNickname,
  defaultSettings,
  onCreateRoom,
  onJoinRoom,
  onUpdateSettings,
  onAddBot,
  onFillWithBots,
  onRemoveSeat,
  onSwitchSeat,
  onStartGame,
  onCancelRoom,
  onLeaveRoom,
  onOpenRules,
}) => {
  const [entryTab, setEntryTab] = useState<'host' | 'join'>(
    initialJoinCode ? 'join' : 'host'
  );
  const [nickname, setNickname] = useState(savedNickname);
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [draftSettings, setDraftSettings] = useState<RoomSettings>(defaultSettings);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // fallback select copy not needed; ignore silently
    }
  };

  // =============================================
  // STATE A: ACTIVE ROOM LOBBY (Host or Guest)
  // =============================================
  if (roomState) {
    const modeCfg = GAME_MODES[roomState.settings.mode];
    const filledCount = roomState.seats.filter((s) => s.playerId !== null).length;
    const isFull = filledCount === roomState.seats.length;
    const inviteUrl = buildInviteLink(roomState.roomCode);

    return (
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Room Code & Share Banner */}
        <div className="rounded-2xl bg-white border border-stone-200 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
              <span>{modeCfg.label}</span>
              <span aria-hidden="true">·</span>
              <span>
                First to {modeCfg.targetSequences}{' '}
                {modeCfg.targetSequences === 1 ? 'Sequence' : 'Sequences'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Auto-closes after 15 min inactive</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-stone-600">
                Room Code
              </span>
              <span className="font-mono-tabular text-2xl sm:text-3xl font-bold tracking-[0.18em] text-stone-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-1.5 select-all">
                {roomState.roomCode}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(roomState.roomCode, 'code')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedType === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Code
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleCopy(inviteUrl, 'link')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedType === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Invite Link Copied
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    Copy Invite Link
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isHost ? (
              <>
                <button
                  type="button"
                  onClick={onStartGame}
                  disabled={!isFull}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                    isFull
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm cursor-pointer'
                      : 'bg-stone-200 text-stone-500 cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Game ({filledCount}/{roomState.seats.length})
                </button>
                <button
                  type="button"
                  onClick={onCancelRoom}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  Cancel Room
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Leave Room
              </button>
            )}
          </div>
        </div>

        {/* Lobby Two-Column Workspace: Seats & Room Rules */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Seats & Teams */}
          <div className="lg:col-span-7 rounded-2xl bg-white border border-stone-200 p-5 sm:p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100">
              <div>
                <h2 className="font-display text-xl font-bold text-stone-900">
                  Table Seats
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Click an open seat to switch sides · Turn order runs Seat 1 to{' '}
                  {roomState.seats.length}
                </p>
              </div>
              {isHost && !isFull && (
                <button
                  type="button"
                  onClick={onFillWithBots}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  Fill Empty with Bots
                </button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {roomState.seats.map((seat) => {
                const team = TEAM_META[seat.teamId];
                const isMe = seat.playerId === roomState.myPlayerId;
                const isEmpty = seat.playerId === null;

                return (
                  <div
                    key={seat.seatIndex}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                      isMe
                        ? 'bg-amber-50/60 border-amber-300'
                        : isEmpty
                          ? 'bg-stone-50/70 border-dashed border-stone-300'
                          : 'bg-white border-stone-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PokerChip teamId={seat.teamId} size="md" />
                      <div className="min-w-0">
                        <div className="text-xs text-stone-500 flex items-center gap-1.5">
                          <span>Seat {seat.seatIndex + 1}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-stone-700">
                            {modeCfg.isTeamMode ? `${team.name} Team` : team.name}
                          </span>
                        </div>
                        {isEmpty ? (
                          <p className="text-sm font-medium text-stone-400 mt-0.5">
                            Open seat
                          </p>
                        ) : (
                          <p className="text-sm font-bold text-stone-900 truncate mt-0.5">
                            {seat.nickname}
                            {isMe ? ' (You)' : ''}
                            {seat.isHost && !isMe ? ' · Host' : ''}
                            {seat.isBot ? ' · AI Bot' : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isEmpty ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onSwitchSeat(seat.seatIndex)}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-stone-100 border border-stone-300 text-stone-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                          >
                            Sit Here
                          </button>
                          {isHost && (
                            <button
                              type="button"
                              onClick={() => onAddBot(seat.seatIndex)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-semibold whitespace-nowrap cursor-pointer"
                              title="Add an AI bot to this seat"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Bot
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          {seat.isBot && !isMe && (
                            <button
                              type="button"
                              onClick={() => onSwitchSeat(seat.seatIndex)}
                              className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium whitespace-nowrap cursor-pointer"
                              title="Swap seats with this bot"
                            >
                              Swap
                            </button>
                          )}
                          {isHost && !seat.isHost && (
                            <button
                              type="button"
                              onClick={() => onRemoveSeat(seat.seatIndex)}
                              className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title={`Remove ${seat.nickname}`}
                              aria-label={`Remove ${seat.nickname}`}
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {!isHost && (
              <p className="mt-5 text-sm text-stone-600 bg-stone-50 border border-stone-200 rounded-xl px-4 py-3">
                Connected to host room <strong>{roomState.roomCode}</strong>.
                Waiting for the host to start the game.
              </p>
            )}
          </div>

          {/* Right 5 cols: Room Rules (Editable by Host, Read-Only for Guests) */}
          <div className="lg:col-span-5 rounded-2xl bg-white border border-stone-200 p-5 sm:p-6 shadow-xs space-y-5">
            <div className="pb-3 border-b border-stone-100">
              <h2 className="font-display text-xl font-bold text-stone-900">
                Room Rules
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                {isHost
                  ? 'Customize house rules before dealing cards.'
                  : 'House rules configured by the room host.'}
              </p>
            </div>

            {/* Mode selector */}
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-2">
                Players &amp; Teams
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
                {MODE_LIST.map((modeId) => {
                  const cfg = GAME_MODES[modeId];
                  const active = roomState.settings.mode === modeId;
                  return (
                    <button
                      key={modeId}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ mode: modeId })}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold text-left border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : isHost
                            ? 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200 cursor-pointer'
                            : 'bg-stone-50 text-stone-500 border-stone-200 cursor-default'
                      }`}
                    >
                      {cfg.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card Draw Mode */}
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Card Draw
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-xl">
                {(['auto', 'manual'] as DrawMode[]).map((dm) => {
                  const active = roomState.settings.drawMode === dm;
                  return (
                    <button
                      key={dm}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ drawMode: dm })}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-stone-900 shadow-xs'
                          : isHost
                            ? 'text-stone-600 hover:text-stone-900 cursor-pointer'
                            : 'text-stone-400 cursor-default'
                      }`}
                    >
                      {dm === 'auto' ? 'Automatic' : 'Manual (Pick + End)'}
                    </button>
                  );
                })}
              </div>
              {roomState.settings.drawMode === 'manual' && (
                <p className="mt-1.5 text-xs text-stone-500">
                  Players must click Pick Card before End Turn or they forfeit
                  the replacement card.
                </p>
              )}
            </div>

            {/* Dead Card Replacement */}
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Dead Card Replacement
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-xl">
                {(['auto', 'manual'] as DeadCardMode[]).map((dcm) => {
                  const active = roomState.settings.deadCardMode === dcm;
                  return (
                    <button
                      key={dcm}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ deadCardMode: dcm })}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-stone-900 shadow-xs'
                          : isHost
                            ? 'text-stone-600 hover:text-stone-900 cursor-pointer'
                            : 'text-stone-400 cursor-default'
                      }`}
                    >
                      {dcm === 'auto' ? 'Automatic' : 'Manual'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Turn Timer */}
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Turn Timer
              </label>
              <div className="grid grid-cols-5 gap-1 p-1 bg-stone-100 rounded-xl">
                {TIMER_OPTIONS.map((sec) => {
                  const active = roomState.settings.turnTimerSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ turnTimerSeconds: sec })}
                      className={`py-2 rounded-lg text-xs font-semibold font-mono-tabular transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-stone-900 shadow-xs'
                          : isHost
                            ? 'text-stone-600 hover:text-stone-900 cursor-pointer'
                            : 'text-stone-400 cursor-default'
                      }`}
                    >
                      {sec === 0 ? 'Off' : `${sec}s`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Host-Only Valid-Cell Highlights & Jack Hints Toggle */}
            <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-stone-800">
                  Board Highlights &amp; Jack Hints
                </p>
                <p className="text-xs text-stone-500 mt-0.5">
                  Off by default · Controlled only by host
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={roomState.settings.showHints}
                disabled={!isHost}
                onClick={() =>
                  onUpdateSettings({ showHints: !roomState.settings.showHints })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  roomState.settings.showHints ? 'bg-emerald-600' : 'bg-stone-300'
                } ${isHost ? 'cursor-pointer' : 'opacity-65 cursor-default'}`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    roomState.settings.showHints
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // =============================================
  // STATE B: HOME / ENTRY SCREEN (Host or Join)
  // =============================================
  const handleHostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nickname.trim();
    if (!cleanName) {
      setFormError('Enter your nickname so everyone knows who you are.');
      return;
    }
    setFormError(null);
    onCreateRoom(cleanName, draftSettings);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nickname.trim();
    const cleanCode = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanName) {
      setFormError('Enter a nickname to join the table.');
      return;
    }
    if (cleanCode.length !== 6) {
      setFormError('Enter the 6-character room code shared by your host.');
      return;
    }
    setFormError(null);
    onJoinRoom(cleanCode, cleanName);
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
        {/* Left 6 cols: Bright Sunlit Family Game Night Hero */}
        <div className="lg:col-span-6 flex flex-col justify-between rounded-3xl bg-white border border-stone-200 overflow-hidden shadow-xs">
          <div className="relative aspect-[16/10] w-full bg-amber-100 overflow-hidden">
            <img
              src={heroTabletopImg}
              alt="Sunlit family game night tabletop with playing cards and colorful emerald, coral, and blue chips"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between">
            <div>
              <h1
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-stone-900 leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Gather around for 5-in-a-row family game night.
              </h1>
              <p className="mt-3 text-sm sm:text-base text-stone-600 leading-relaxed">
                Play classic 10×10 card-and-chip strategy with 2 to 6 players
                right in your browser. Share a 6-character room code, add smart
                AI bots to open seats, and connect directly peer-to-peer—no
                accounts required.
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
              <div className="flex items-center gap-2">
                <span>2–6 Players</span>
                <span aria-hidden="true">·</span>
                <span>Teams or Solo</span>
                <span aria-hidden="true">·</span>
                <span>Peer-to-Peer</span>
              </div>
              <button
                type="button"
                onClick={onOpenRules}
                className="font-semibold text-emerald-800 hover:underline cursor-pointer whitespace-nowrap"
              >
                Read Rules
              </button>
            </div>
          </div>
        </div>

        {/* Right 6 cols: Host or Join Action Card */}
        <div className="lg:col-span-6 rounded-3xl bg-white border border-stone-200 p-6 sm:p-8 shadow-xs flex flex-col justify-between">
          <div>
            {/* Segmented Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setEntryTab('host');
                  setFormError(null);
                }}
                className={`py-2.5 px-4 rounded-lg text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  entryTab === 'host'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Host a Room
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryTab('join');
                  setFormError(null);
                }}
                className={`py-2.5 px-4 rounded-lg text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  entryTab === 'join'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Join with Code
              </button>
            </div>

            {formError && (
              <p
                role="alert"
                className="mt-4 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
              >
                {formError}
              </p>
            )}

            {entryTab === 'host' ? (
              <form onSubmit={handleHostSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="host-nickname"
                    className="block text-xs font-bold text-stone-700 mb-1.5"
                  >
                    Your Nickname
                  </label>
                  <input
                    id="host-nickname"
                    type="text"
                    maxLength={18}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="e.g., Maya, Dad, Grandpa Sam"
                    className="w-full rounded-xl border border-stone-300 bg-[#FFFDF9] px-4 py-2.5 text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    Game Mode
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {MODE_LIST.map((modeId) => {
                      const cfg = GAME_MODES[modeId];
                      const active = draftSettings.mode === modeId;
                      return (
                        <button
                          key={modeId}
                          type="button"
                          onClick={() =>
                            setDraftSettings((s) => ({ ...s, mode: modeId }))
                          }
                          className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                          }`}
                        >
                          {cfg.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1.5">
                      Card Draw
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl">
                      {(['auto', 'manual'] as DrawMode[]).map((dm) => (
                        <button
                          key={dm}
                          type="button"
                          onClick={() =>
                            setDraftSettings((s) => ({ ...s, drawMode: dm }))
                          }
                          className={`py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            draftSettings.drawMode === dm
                              ? 'bg-white text-stone-900 shadow-xs'
                              : 'text-stone-600'
                          }`}
                        >
                          {dm === 'auto' ? 'Auto' : 'Manual'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1.5">
                      Dead Card Swap
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl">
                      {(['auto', 'manual'] as DeadCardMode[]).map((dcm) => (
                        <button
                          key={dcm}
                          type="button"
                          onClick={() =>
                            setDraftSettings((s) => ({ ...s, deadCardMode: dcm }))
                          }
                          className={`py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            draftSettings.deadCardMode === dcm
                              ? 'bg-white text-stone-900 shadow-xs'
                              : 'text-stone-600'
                          }`}
                        >
                          {dcm === 'auto' ? 'Auto' : 'Manual'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    Turn Timer
                  </label>
                  <div className="grid grid-cols-5 gap-1 p-1 bg-stone-100 rounded-xl">
                    {TIMER_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          setDraftSettings((s) => ({
                            ...s,
                            turnTimerSeconds: sec,
                          }))
                        }
                        className={`py-1.5 rounded-lg text-xs font-semibold font-mono-tabular transition-colors whitespace-nowrap cursor-pointer ${
                          draftSettings.turnTimerSeconds === sec
                            ? 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-600'
                        }`}
                      >
                        {sec === 0 ? 'Off' : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <div>
                    <p className="text-xs font-bold text-stone-800">
                      Valid-Cell Highlights &amp; Jack Hints
                    </p>
                    <p className="text-xs text-stone-500">
                      Off by default · Host-only setting
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftSettings.showHints}
                    onClick={() =>
                      setDraftSettings((s) => ({
                        ...s,
                        showHints: !s.showHints,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      draftSettings.showHints ? 'bg-emerald-600' : 'bg-stone-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        draftSettings.showHints ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={connectionStatus === 'connecting'}
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#E85D2C] hover:bg-[#D14D1F] disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  {connectionStatus === 'connecting'
                    ? 'Creating Room...'
                    : 'Create Game Room'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="join-nickname"
                    className="block text-xs font-bold text-stone-700 mb-1.5"
                  >
                    Your Nickname
                  </label>
                  <input
                    id="join-nickname"
                    type="text"
                    maxLength={18}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full rounded-xl border border-stone-300 bg-[#FFFDF9] px-4 py-2.5 text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label
                    htmlFor="join-code"
                    className="block text-xs font-bold text-stone-700 mb-1.5"
                  >
                    6-Character Room Code
                  </label>
                  <input
                    id="join-code"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                      )
                    }
                    placeholder="ABC234"
                    className="w-full rounded-xl border border-stone-300 bg-[#FFFDF9] px-4 py-3 text-center font-mono-tabular text-xl font-bold tracking-[0.22em] uppercase text-stone-900 placeholder:text-stone-300 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                  />
                </div>

                <p className="text-xs text-stone-500 leading-relaxed">
                  Ask the host for their 6-character code or open the invite
                  link they shared. No login or account needed.
                </p>

                <button
                  type="submit"
                  disabled={connectionStatus === 'connecting'}
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {connectionStatus === 'connecting'
                    ? 'Connecting to Host...'
                    : 'Join Game Room'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
