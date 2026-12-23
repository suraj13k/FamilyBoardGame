import React, { useEffect, useRef } from 'react';
import { RotateCcw, Trophy, Users } from 'lucide-react';
import {
  ClientRoomState,
  GAME_MODES,
  TEAM_META,
} from '../game/types';
import { PokerChip } from './PokerChip';

interface VictoryOverlayProps {
  roomState: ClientRoomState;
  isHost: boolean;
  onPlayAgain: () => void;
  onReturnToLobby: () => void;
  onViewLeaderboard: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  angle: number;
  spin: number;
}

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({
  roomState,
  isHost,
  onPlayAgain,
  onReturnToLobby,
  onViewLeaderboard,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = ['#10B981', '#EF4444', '#2563EB', '#F59E0B', '#FBBF24', '#F97316'];
    const pieces: ConfettiPiece[] = [];
    for (let i = 0; i < 140; i++) {
      pieces.push({
        x: Math.random() * window.innerWidth,
        y: -20 - Math.random() * window.innerHeight * 0.85,
        vx: (Math.random() - 0.5) * 3.2,
        vy: 2.2 + Math.random() * 3.8,
        w: 7 + Math.random() * 6,
        h: 4 + Math.random() * 4,
        color: palette[i % palette.length],
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.16,
      });
    }

    const render = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.spin;
        if (p.y > window.innerHeight + 24) {
          p.y = -18;
          p.x = Math.random() * window.innerWidth;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      animId = window.requestAnimationFrame(render);
    };
    animId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  if (roomState.winnerTeamId === null) return null;

  const winnerMeta = TEAM_META[roomState.winnerTeamId];
  const modeCfg = GAME_MODES[roomState.settings.mode];
  const winners = roomState.seats.filter(
    (s) => s.teamId === roomState.winnerTeamId && s.playerId !== null
  );
  const winnerSeqCount = roomState.sequences.filter(
    (s) => s.teamId === roomState.winnerTeamId
  ).length;

  const headline = modeCfg.isTeamMode
    ? `${winnerMeta.name} Team Wins!`
    : `${winners[0]?.nickname || winnerMeta.name} Wins!`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-heading"
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 w-full h-full"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl bg-[#FFFDF9] border border-stone-200 shadow-2xl p-6 sm:p-8 text-center">
        <div className="mx-auto mb-4 w-16 h-16 rounded-2xl bg-amber-100 border border-amber-300 flex items-center justify-center">
          <Trophy className="w-8 h-8 text-amber-600" />
        </div>

        <h2
          id="victory-heading"
          className="font-display text-3xl font-extrabold tracking-tight text-stone-900"
        >
          {headline}
        </h2>

        <p className="mt-2 text-sm text-stone-600">
          Completed{' '}
          <span className="font-semibold text-stone-900 tabular-nums">
            {winnerSeqCount} {winnerSeqCount === 1 ? 'sequence' : 'sequences'}
          </span>{' '}
          to claim game night victory.
        </p>

        {/* Winning roster */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 py-3 border-y border-stone-200/80">
          <PokerChip teamId={roomState.winnerTeamId} size="md" locked />
          <span className="text-sm font-semibold text-stone-800">
            {winners.map((w) => w.nickname).join(' · ')}
          </span>
        </div>

        <p className="mt-3 text-xs text-stone-500">
          Results saved to your browser Family Leaderboard.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={onPlayAgain}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={onReturnToLobby}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-4 h-4" />
                Back to Lobby
              </button>
            </>
          ) : (
            <p className="text-sm font-medium text-stone-600">
              Waiting for the host to start another round...
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onViewLeaderboard}
          className="mt-4 text-xs font-semibold text-[#C6491E] hover:underline cursor-pointer"
        >
          View Family Leaderboard
        </button>
      </div>
    </div>
  );
};
