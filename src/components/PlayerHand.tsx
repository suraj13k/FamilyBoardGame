import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Layers, RefreshCw } from 'lucide-react';
import { isOneEyedJack, isTwoEyedJack } from '../game/boardLayout';
import { isCardDead } from '../game/engine';
import {
  BoardCell,
  Card,
  DeadCardMode,
  DrawMode,
  TurnSubPhase,
} from '../game/types';
import { PlayingCard } from './PlayingCard';

interface PlayerHandProps {
  hand: Card[];
  board: BoardCell[][];
  selectedCardId: string | null;
  onSelectCard: (cardId: string) => void;
  isMyTurn: boolean;
  turnSubPhase: TurnSubPhase;
  drawMode: DrawMode;
  deadCardMode: DeadCardMode;
  hasDrawnThisTurn: boolean;
  hasReplacedDeadCardThisTurn: boolean;
  showHints: boolean; // Controlled strictly by Host
  boldCardText: boolean;
  deckCount: number;
  onPickCard: () => void;
  onEndTurn: () => void;
  onReplaceDeadCard: (cardId: string) => void;
}

/**
 * Dynamically adapts hand card dimensions using ResizeObserver + viewport height
 * so ALL cards in hand (up to 7 cards) are always visible simultaneously
 * with zero horizontal or vertical scrolling on every device.
 */
export const PlayerHand: React.FC<PlayerHandProps> = ({
  hand,
  board,
  selectedCardId,
  onSelectCard,
  isMyTurn,
  turnSubPhase,
  drawMode,
  deadCardMode,
  hasDrawnThisTurn,
  hasReplacedDeadCardThisTurn,
  showHints,
  boldCardText,
  deckCount,
  onPickCard,
  onEndTurn,
  onReplaceDeadCard,
}) => {
  const rackRef = useRef<HTMLDivElement | null>(null);
  const [cardDims, setCardDims] = useState<{ width: number; height: number; gap: number }>({
    width: 74,
    height: 102,
    gap: 8,
  });

  useEffect(() => {
    const el = rackRef.current;
    if (!el) return;

    const computeCardSize = () => {
      const rect = el.getBoundingClientRect();
      const count = Math.max(hand.length, 1);
      const availW = Math.max(260, rect.width);
      const viewportH = window.innerHeight || 800;

      // Keep proportional gap tight on small widths and airy on wide screens
      const gap = availW < 420 ? 4 : availW < 640 ? 6 : 10;
      const totalGap = gap * Math.max(0, count - 1);

      // Fit every single card in the hand across available width with zero horizontal scrolling
      const maxWidthPerCard = Math.floor((availW - totalGap) / count);

      // Cap card height proportionally to viewport height so the 10x10 board always gets ample room
      const maxHeightForViewport = Math.floor(
        Math.max(54, Math.min(112, viewportH * 0.145))
      );

      // Playing card aspect ratio (width / height ≈ 0.72)
      const CARD_ASPECT = 0.72;
      const maxWidthByHeight = Math.floor(maxHeightForViewport * CARD_ASPECT);

      const width = Math.max(36, Math.min(82, maxWidthPerCard, maxWidthByHeight));
      const height = Math.max(52, Math.min(maxHeightForViewport, Math.round(width / CARD_ASPECT)));

      setCardDims({ width, height, gap });
    };

    computeCardSize();
    const observer = new ResizeObserver(computeCardSize);
    observer.observe(el);
    window.addEventListener('resize', computeCardSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', computeCardSize);
    };
  }, [hand.length]);

  const selectedCard = hand.find((c) => c.id === selectedCardId) ?? null;
  const selectedIsDead = selectedCard ? isCardDead(selectedCard.code, board) : false;

  // Jack rule hints appear ONLY when Host enabled showHints
  let jackHintText: string | null = null;
  if (showHints && selectedCard && isMyTurn && turnSubPhase === 'PLAY_CARD') {
    if (isTwoEyedJack(selectedCard.code)) {
      jackHintText = 'Two-Eyed Jack (Wild): Place your chip on any open board space.';
    } else if (isOneEyedJack(selectedCard.code)) {
      jackHintText = 'One-Eyed Jack (Remove): Click any unlocked opponent chip to remove it.';
    }
  }

  const showManualDrawControls =
    isMyTurn && drawMode === 'manual' && turnSubPhase === 'AWAITING_DRAW';

  const canManualReplaceDead =
    isMyTurn &&
    turnSubPhase === 'PLAY_CARD' &&
    deadCardMode === 'manual' &&
    !hasReplacedDeadCardThisTurn &&
    selectedCard !== null &&
    selectedIsDead;

  return (
    <div className="w-full shrink-0 bg-white/95 border-t border-stone-200/90 px-2 sm:px-4 py-1.5 sm:py-2 shadow-[0_-4px_18px_rgba(28,25,23,0.06)]">
      {/* Contextual hint or manual action row */}
      {(jackHintText || showManualDrawControls || canManualReplaceDead) && (
        <div className="max-w-5xl mx-auto mb-1.5 flex flex-wrap items-center justify-center gap-2">
          {jackHintText && (
            <p className="text-[11px] sm:text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
              {jackHintText}
            </p>
          )}

          {canManualReplaceDead && selectedCard && (
            <button
              type="button"
              onClick={() => onReplaceDeadCard(selectedCard.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Replace Dead Card
            </button>
          )}

          {showManualDrawControls && (
            <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1">
              <span className="text-xs font-medium text-stone-600 hidden md:inline">
                {hasDrawnThisTurn
                  ? 'Card picked — pass turn when ready'
                  : 'Draw your replacement card before ending turn'}
              </span>
              <button
                type="button"
                onClick={onPickCard}
                disabled={hasDrawnThisTurn || deckCount === 0}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  hasDrawnThisTurn || deckCount === 0
                    ? 'bg-stone-200 text-stone-500 cursor-not-allowed'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs cursor-pointer'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                {hasDrawnThisTurn ? 'Card Picked' : 'Pick Card'}
              </button>
              <button
                type="button"
                onClick={onEndTurn}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hasDrawnThisTurn
                    ? 'bg-[#E85D2C] hover:bg-[#D14D1F] text-white shadow-xs'
                    : 'bg-white hover:bg-stone-100 text-stone-800 border border-stone-300'
                }`}
                title={
                  hasDrawnThisTurn
                    ? 'Pass turn to the next player'
                    : 'End turn without drawing (forfeits replacement card)'
                }
              >
                End Turn
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Zero-scroll fluid hand rack: every card always visible side-by-side */}
      <div
        ref={rackRef}
        className="w-full max-w-5xl mx-auto flex items-end justify-center pt-2 pb-0.5 overflow-visible"
        style={{ gap: `${cardDims.gap}px` }}
      >
        {hand.length === 0 ? (
          <p className="text-xs sm:text-sm text-stone-500 py-3">
            No cards remaining in hand.
          </p>
        ) : (
          hand.map((card) => {
            const dead = isCardDead(card.code, board);
            const isSelected = card.id === selectedCardId;

            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectCard(card.id)}
                className="shrink-0 rounded-lg sm:rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
                aria-pressed={isSelected}
                aria-label={`Card ${card.code}${dead ? ' (dead card)' : ''}`}
              >
                <PlayingCard
                  cardCode={card.code}
                  variant="hand"
                  boldCardText={boldCardText}
                  selected={isSelected}
                  isDead={dead}
                  handWidth={cardDims.width}
                  handHeight={cardDims.height}
                />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
