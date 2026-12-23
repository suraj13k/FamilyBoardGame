import React, { useEffect, useMemo, useRef, useState } from 'react';
import { isOneEyedJack } from '../game/boardLayout';
import { getValidTargetCells } from '../game/engine';
import {
  BoardCell,
  Card,
  CompletedSequence,
  LastMoveInfo,
  TEAM_META,
  TeamId,
} from '../game/types';
import { PlayingCard } from './PlayingCard';
import { PokerChip } from './PokerChip';

interface GameBoardProps {
  board: BoardCell[][];
  sequences: CompletedSequence[];
  selectedCard: Card | null;
  myTeamId: TeamId | null;
  isMyTurn: boolean;
  canPlayCard: boolean;
  showHints: boolean; // Controlled strictly by Host (OFF by default)
  boldCardText: boolean;
  lastMove: LastMoveInfo | null;
  onCellClick: (row: number, col: number) => void;
  invalidShakeKey: string | null; // "row,col,timestamp"
}

/**
 * Dynamically sized 10x10 Sequence board that fills available viewport space
 * while preserving authentic playing-card cell proportions across all screens.
 */
export const GameBoard: React.FC<GameBoardProps> = ({
  board,
  sequences,
  selectedCard,
  myTeamId,
  isMyTurn,
  canPlayCard,
  showHints,
  boldCardText,
  lastMove,
  onCellClick,
  invalidShakeKey,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [boardSize, setBoardSize] = useState<{ width: number; height: number; cellScale: number }>({
    width: 680,
    height: 540,
    cellScale: 58,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const computeSize = () => {
      const rect = el.getBoundingClientRect();
      const pad = 6;
      const availW = Math.max(180, rect.width - pad);
      const availH = Math.max(150, rect.height - pad);

      // Playing-card aspect ratio adapts smoothly from portrait card (0.74) on mobile
      // to classic horizontal Sequence tabletop card proportion (1.36) on wide screens
      const containerAspect = availW / availH;
      const clampedAspect = Math.max(0.74, Math.min(1.36, containerAspect));

      let width = availW;
      let height = width / clampedAspect;
      if (height > availH) {
        height = availH;
        width = height * clampedAspect;
      }

      const frameInset = width < 420 ? 16 : 26;
      const cellW = (width - frameInset) / 10;
      const cellH = (height - frameInset) / 10;
      const cellScale = Math.min(cellW, cellH);

      setBoardSize({
        width: Math.floor(width),
        height: Math.floor(height),
        cellScale,
      });
    };

    computeSize();
    const observer = new ResizeObserver(computeSize);
    observer.observe(el);
    window.addEventListener('resize', computeSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', computeSize);
    };
  }, []);

  // Valid cells are highlighted ONLY when Host has enabled showHints
  const validCellSet = useMemo(() => {
    const set = new Set<string>();
    if (!showHints || !isMyTurn || !canPlayCard || !selectedCard || myTeamId === null) {
      return set;
    }
    const cells = getValidTargetCells(selectedCard.code, myTeamId, board);
    for (const pt of cells) {
      set.add(`${pt.row},${pt.col}`);
    }
    return set;
  }, [showHints, isMyTurn, canPlayCard, selectedCard, myTeamId, board]);

  const isOneEyedSelected = selectedCard ? isOneEyedJack(selectedCard.code) : false;

  const shakeCoords = useMemo(() => {
    if (!invalidShakeKey) return null;
    const parts = invalidShakeKey.split(',');
    return parts.length >= 2 ? `${parts[0]},${parts[1]}` : null;
  }, [invalidShakeKey]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full flex items-center justify-center overflow-hidden p-1"
    >
      {/* Honey-oak wooden board frame */}
      <div
        className="relative oak-frame rounded-2xl p-[7px] sm:p-[10px] shadow-[0_14px_34px_rgba(28,25,23,0.22)] transition-none"
        style={{
          width: `${boardSize.width}px`,
          height: `${boardSize.height}px`,
        }}
      >
        {/* Inner botanical emerald felt tabletop */}
        <div className="relative w-full h-full felt-surface rounded-xl p-[5px] sm:p-[7px] shadow-inner">
          {/* 10x10 playing-card grid */}
          <div className="w-full h-full grid grid-cols-10 grid-rows-10 gap-[3px] sm:gap-[4px]">
            {board.map((rowArr) =>
              rowArr.map((cell) => {
                const key = `${cell.row},${cell.col}`;
                const isHinted = validCellSet.has(key);
                const isLastMoved =
                  lastMove !== null &&
                  lastMove.row === cell.row &&
                  lastMove.col === cell.col;
                const isShaking = shakeCoords === key;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onCellClick(cell.row, cell.col)}
                    className={`relative w-full h-full rounded-[5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-transform duration-150 ${
                      isMyTurn && canPlayCard && selectedCard && !cell.isFreeCorner
                        ? 'cursor-pointer active:scale-95'
                        : 'cursor-default'
                    } ${
                      isHinted
                        ? isOneEyedSelected
                          ? 'z-10 animate-remove-hint-ring'
                          : 'z-10 animate-hint-ring'
                        : ''
                    } ${isShaking ? 'animate-gentle-shake z-20' : ''}`}
                    aria-label={
                      cell.isFreeCorner
                        ? 'Free wild corner space'
                        : `Board card ${cell.cardCode}${
                            cell.chipTeam !== null
                              ? `, occupied by ${TEAM_META[cell.chipTeam].name}`
                              : ', open'
                          }`
                    }
                  >
                    <PlayingCard
                      cardCode={cell.cardCode}
                      variant="board"
                      boldCardText={boldCardText}
                      cellScale={boardSize.cellScale}
                    />

                    {/* Subtle warm highlight ring for the most recent move */}
                    {isLastMoved && (
                      <span
                        className="pointer-events-none absolute inset-0 rounded-[5px] ring-2 ring-amber-300/95 ring-inset"
                        aria-hidden="true"
                      />
                    )}

                    {/* Placed chip */}
                    {cell.chipTeam !== null && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <PokerChip
                          teamId={cell.chipTeam}
                          locked={cell.lockedByTeam !== null}
                          isRecent={isLastMoved && lastMove?.action === 'place'}
                          size="board"
                        />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Completed 5-in-a-row sequence connector lines overlay */}
          {sequences.length > 0 && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-[5px] sm:inset-[7px] w-[calc(100%-10px)] sm:w-[calc(100%-14px)] h-[calc(100%-10px)] sm:h-[calc(100%-14px)] z-20"
              aria-hidden="true"
            >
              {sequences.map((seq) => {
                const first = seq.cells[0];
                const last = seq.cells[seq.cells.length - 1];
                const x1 = first.col * 10 + 5;
                const y1 = first.row * 10 + 5;
                const x2 = last.col * 10 + 5;
                const y2 = last.row * 10 + 5;
                const meta = TEAM_META[seq.teamId];

                return (
                  <g key={seq.id} className="animate-sequence-pop">
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#FBBF24"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeOpacity="0.92"
                    />
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={meta.lineColor}
                      strokeWidth="1.05"
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
};
