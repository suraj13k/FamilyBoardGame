import React from 'react';
import {
  SUIT_SYMBOLS,
  isOneEyedJack,
  isRedSuit,
  isTwoEyedJack,
  parseCardCode,
} from '../game/boardLayout';

interface PlayingCardProps {
  cardCode: string;
  variant: 'board' | 'hand' | 'mini';
  boldCardText: boolean;
  selected?: boolean;
  isDead?: boolean;
  showJackEyeCue?: boolean;
  cellScale?: number; // Adaptive pixel size hint for board cells
  handWidth?: number; // Fluid pixel width for hand cards
  handHeight?: number; // Fluid pixel height for hand cards
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  cardCode,
  variant,
  boldCardText,
  selected = false,
  isDead = false,
  showJackEyeCue = true,
  cellScale = 64,
  handWidth = 76,
  handHeight = 106,
}) => {
  if (cardCode === 'FREE') {
    return (
      <div className="w-full h-full rounded-[5px] bg-gradient-to-br from-amber-200 via-amber-100 to-amber-300 border border-amber-500/70 flex flex-col items-center justify-center select-none overflow-hidden shadow-inner">
        <svg
          viewBox="0 0 24 24"
          className="w-[46%] h-[46%] text-amber-700 drop-shadow-xs"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 2l2.6 6.2 6.7.6-5.1 4.4 1.5 6.6L12 16.3 6.3 19.8l1.5-6.6-5.1-4.4 6.7-.6L12 2z" />
        </svg>
        <span
          className={`leading-none tracking-tight text-amber-950 ${
            boldCardText ? 'font-extrabold' : 'font-bold'
          }`}
          style={{
            fontSize: `${Math.max(7, Math.min(13, cellScale * 0.17))}px`,
          }}
        >
          FREE
        </span>
      </div>
    );
  }

  const parsed = parseCardCode(cardCode);
  if (!parsed) return null;

  const red = isRedSuit(parsed.suit);
  const symbol = SUIT_SYMBOLS[parsed.suit];
  const colorClass = red ? 'text-[#CF2232]' : 'text-[#18212D]';
  const twoEyed = isTwoEyedJack(cardCode);
  const oneEyed = isOneEyedJack(cardCode);

  if (variant === 'board') {
    const rankPx = boldCardText
      ? Math.max(10, Math.min(24, cellScale * 0.36))
      : Math.max(9, Math.min(19, cellScale * 0.27));
    const centerSuitPx = boldCardText
      ? Math.max(12, Math.min(30, cellScale * 0.46))
      : Math.max(11, Math.min(26, cellScale * 0.39));

    return (
      <div
        className={`relative w-full h-full rounded-[4px] sm:rounded-[5px] bg-[#FFFDF8] border transition-colors select-none overflow-hidden flex flex-col justify-between p-[2px] sm:p-[4px] ${
          boldCardText ? 'border-slate-400/90' : 'border-stone-300/90'
        }`}
      >
        {/* Top-left rank & suit */}
        <div
          className={`flex items-center gap-[1px] leading-none z-10 ${colorClass} ${
            boldCardText ? 'font-extrabold tracking-tight' : 'font-bold'
          }`}
          style={{ fontSize: `${rankPx}px` }}
        >
          <span>{parsed.rank}</span>
          <span style={{ fontSize: `${Math.max(8, rankPx * 0.85)}px` }}>
            {symbol}
          </span>
        </div>

        {/* Center crisp suit pip */}
        <div
          className={`absolute inset-0 flex items-center justify-center pointer-events-none ${colorClass} ${
            boldCardText ? 'opacity-25' : 'opacity-20'
          }`}
          style={{ fontSize: `${centerSuitPx * 1.15}px` }}
          aria-hidden="true"
        >
          {symbol}
        </div>

        {/* Bottom-right subtle mirrored index */}
        <div
          className={`self-end leading-none z-10 rotate-180 hidden sm:flex items-center gap-[1px] ${colorClass} ${
            boldCardText ? 'font-extrabold opacity-90' : 'font-semibold opacity-65'
          }`}
          style={{ fontSize: `${Math.max(8, rankPx * 0.72)}px` }}
          aria-hidden="true"
        >
          <span>{parsed.rank}</span>
          <span>{symbol}</span>
        </div>
      </div>
    );
  }

  if (variant === 'mini') {
    return (
      <div
        className={`w-10 h-14 rounded-md bg-[#FFFDF8] border border-stone-300 shadow-xs flex flex-col items-center justify-center select-none ${colorClass}`}
      >
        <span className={boldCardText ? 'text-base font-extrabold leading-none' : 'text-sm font-bold leading-none'}>
          {parsed.rank}
        </span>
        <span className="text-base leading-none mt-0.5">{symbol}</span>
      </div>
    );
  }

  // Hand variant: fluid responsive playing card sized to fit all cards on screen with zero scrolling
  const compact = handWidth < 56 || handHeight < 76;
  const rankFontPx = boldCardText
    ? Math.max(12, Math.min(24, handWidth * 0.3))
    : Math.max(11, Math.min(19, handWidth * 0.24));
  const cornerSuitPx = Math.max(10, Math.min(20, rankFontPx * 0.86));
  const centerSuitPx = boldCardText
    ? Math.max(16, Math.min(36, handWidth * 0.44))
    : Math.max(14, Math.min(30, handWidth * 0.36));
  const eyeW = Math.max(10, Math.min(15, handWidth * 0.2));
  const eyeH = Math.max(7, Math.min(11, eyeW * 0.7));

  return (
    <div
      style={{
        width: `${handWidth}px`,
        height: `${handHeight}px`,
        padding: compact ? '3px 4px' : '6px 7px',
      }}
      className={`relative rounded-lg sm:rounded-xl bg-[#FFFDF9] border-2 select-none flex flex-col justify-between transition-transform duration-150 ${
        selected
          ? 'border-amber-500 shadow-[0_8px_18px_rgba(245,158,11,0.35)] -translate-y-1.5 sm:-translate-y-2'
          : isDead
            ? 'border-stone-300 opacity-75 bg-stone-100'
            : 'border-stone-300/90 shadow-md hover:-translate-y-1 hover:border-stone-400'
      }`}
    >
      {/* Top-left rank & suit */}
      <div
        className={`flex ${compact ? 'flex-row items-center gap-[1px]' : 'flex-col items-start'} leading-none ${colorClass}`}
      >
        <span
          className={boldCardText ? 'font-extrabold tracking-tight' : 'font-bold'}
          style={{ fontSize: `${rankFontPx}px` }}
        >
          {parsed.rank}
        </span>
        <span
          className="leading-none"
          style={{ fontSize: `${cornerSuitPx}px` }}
        >
          {symbol}
        </span>
      </div>

      {/* Center artwork */}
      <div className={`flex flex-col items-center justify-center ${colorClass}`}>
        {twoEyed || oneEyed ? (
          <div className="flex flex-col items-center">
            <span className="leading-none" style={{ fontSize: `${centerSuitPx * 0.88}px` }}>
              {symbol}
            </span>
            {showJackEyeCue && (
              <div
                className="flex items-center gap-[2px] mt-0.5 text-slate-600"
                title={twoEyed ? 'Two-Eyed Jack' : 'One-Eyed Jack'}
              >
                <svg
                  viewBox="0 0 16 10"
                  style={{ width: `${eyeW}px`, height: `${eyeH}px` }}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <path d="M1 5s2.8-3.5 7-3.5S15 5 15 5s-2.8 3.5-7 3.5S1 5 1 5z" />
                  <circle cx="8" cy="5" r="1.6" fill="currentColor" />
                </svg>
                {twoEyed && (
                  <svg
                    viewBox="0 0 16 10"
                    style={{ width: `${eyeW}px`, height: `${eyeH}px` }}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  >
                    <path d="M1 5s2.8-3.5 7-3.5S15 5 15 5s-2.8 3.5-7 3.5S1 5 1 5z" />
                    <circle cx="8" cy="5" r="1.6" fill="currentColor" />
                  </svg>
                )}
              </div>
            )}
          </div>
        ) : (
          <span
            className={`leading-none ${boldCardText ? '' : 'opacity-90'}`}
            style={{ fontSize: `${centerSuitPx}px` }}
          >
            {symbol}
          </span>
        )}
      </div>

      {/* Bottom-right mirrored corner (shown when card is roomy enough) */}
      {!compact && (
        <div
          className={`self-end flex flex-col items-end leading-none rotate-180 ${colorClass} opacity-75`}
          aria-hidden="true"
        >
          <span
            className={boldCardText ? 'font-extrabold' : 'font-bold'}
            style={{ fontSize: `${Math.max(10, rankFontPx * 0.68)}px` }}
          >
            {parsed.rank}
          </span>
        </div>
      )}

      {/* Dead card subtle ribbon */}
      {isDead && (
        <div className="absolute inset-x-0.5 bottom-1 rounded bg-stone-800/90 text-white text-[9px] sm:text-[10px] font-bold text-center py-0.5 leading-none">
          Dead
        </div>
      )}
    </div>
  );
};
