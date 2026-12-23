import React from 'react';
import { TEAM_META, TeamId } from '../game/types';

interface PokerChipProps {
  teamId: TeamId;
  locked?: boolean;
  isRecent?: boolean;
  size?: 'board' | 'sm' | 'md';
}

export const PokerChip: React.FC<PokerChipProps> = ({
  teamId,
  locked = false,
  isRecent = false,
  size = 'board',
}) => {
  const meta = TEAM_META[teamId];

  const sizeClass =
    size === 'sm'
      ? 'w-5 h-5'
      : size === 'md'
        ? 'w-7 h-7'
        : 'w-[74%] h-[74%] max-w-[46px] max-h-[46px]';

  return (
    <div
      className={`relative rounded-full flex items-center justify-center select-none pointer-events-none ${sizeClass} ${
        isRecent ? 'animate-chip-pop' : ''
      }`}
      style={{
        background: `radial-gradient(circle at 32% 28%, ${meta.chipRing} 0%, ${meta.chipFill} 38%, ${meta.chipBorder} 100%)`,
        boxShadow: locked
          ? '0 0 0 2.5px #FBBF24, 0 3px 8px rgba(0,0,0,0.42), inset 0 1px 2px rgba(255,255,255,0.55)'
          : '0 3px 7px rgba(0,0,0,0.38), inset 0 1px 2px rgba(255,255,255,0.5)',
      }}
      aria-label={`${meta.name} chip${locked ? ' (locked sequence)' : ''}`}
    >
      {/* Classic dashed poker chip inner ring */}
      <svg
        viewBox="0 0 36 36"
        className="w-full h-full"
        aria-hidden="true"
      >
        <circle
          cx="18"
          cy="18"
          r="14.5"
          fill="none"
          stroke="rgba(255,255,255,0.68)"
          strokeWidth="2"
          strokeDasharray="4 3.5"
        />
        <circle
          cx="18"
          cy="18"
          r="10.5"
          fill="rgba(255,255,255,0.18)"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1"
        />

        {/* Color-blind accessible geometric emblem per team */}
        {meta.emblem === 'star' && (
          <path
            d="M18 11.2l1.85 3.75 4.15.6-3 2.92.71 4.13L18 20.65l-3.71 1.95.71-4.13-3-2.92 4.15-.6L18 11.2z"
            fill="#FFFFFF"
            fillOpacity="0.95"
          />
        )}
        {meta.emblem === 'diamond' && (
          <path
            d="M18 11.2l5.8 6.8-5.8 6.8-5.8-6.8L18 11.2z"
            fill="#FFFFFF"
            fillOpacity="0.95"
          />
        )}
        {meta.emblem === 'hexagon' && (
          <path
            d="M18 11.2l5.6 3.25v6.5L18 24.2l-5.6-3.25v-6.5L18 11.2z"
            fill="#FFFFFF"
            fillOpacity="0.95"
          />
        )}
      </svg>

      {locked && size === 'board' && (
        <span
          className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-amber-400 border border-amber-800 flex items-center justify-center"
          title="Locked in Sequence"
        >
          <span className="w-1 h-1 rounded-full bg-amber-950" />
        </span>
      )}
    </div>
  );
};
