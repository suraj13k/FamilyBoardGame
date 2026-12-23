import React from 'react';
import { X } from 'lucide-react';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  open,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-heading"
    >
      <div className="relative w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#FFFDF9] border border-stone-200 shadow-2xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-stone-200">
          <div>
            <h2
              id="rules-heading"
              className="font-display text-2xl font-extrabold text-stone-900"
            >
              How to Play Family Board Game
            </h2>
            <p className="text-sm text-stone-600 mt-0.5">
              Classic 5-in-a-row card &amp; board strategy for 2 to 6 players.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
            aria-label="Close rules"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm text-stone-700 leading-relaxed">
          <div>
            <h3 className="font-display text-base font-bold text-stone-900">
              1. Objective
            </h3>
            <p className="mt-1">
              Match cards in your hand to spaces on the 10×10 board to place
              your team’s chips. Connect <strong>5 chips in a row</strong>{' '}
              (horizontally, vertically, or diagonally) to score a Sequence.
              With 2 players or 2 teams, the first to{' '}
              <strong>2 sequences</strong> wins; with 3 players or 3 teams, the
              first to <strong>1 sequence</strong> wins.
            </p>
          </div>

          <div>
            <h3 className="font-display text-base font-bold text-stone-900">
              2. Four Free Wild Corners
            </h3>
            <p className="mt-1">
              The four golden <strong>FREE</strong> corners count automatically
              as a chip for every player and team. Use a corner plus 4 of your
              own chips to complete a sequence!
            </p>
          </div>

          <div>
            <h3 className="font-display text-base font-bold text-stone-900">
              3. Special Jacks
            </h3>
            <ul className="mt-1.5 space-y-1.5 list-disc pl-5">
              <li>
                <strong>Two-Eyed Jacks (J♣ &amp; J♦):</strong> Wild! Place your
                chip on any open card space on the board.
              </li>
              <li>
                <strong>One-Eyed Jacks (J♠ &amp; J♥):</strong> Remove any single
                opponent chip from the board—unless that chip is already locked
                inside a completed sequence.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-base font-bold text-stone-900">
              4. Dead Cards &amp; Card Draw Options
            </h3>
            <ul className="mt-1.5 space-y-1.5 list-disc pl-5">
              <li>
                <strong>Dead Cards:</strong> If both matching spaces for a card
                are already covered by chips, that card is dead. In Automatic
                mode it swaps out automatically; in Manual mode select the dead
                card and click <em>Replace Dead Card</em> before playing.
              </li>
              <li>
                <strong>Manual Card Draw:</strong> After playing a card, click{' '}
                <em>Pick Card</em> from the deck and then <em>End Turn</em>. If
                you end your turn or run out of time before picking, you forfeit
                that replacement card—just like real tabletop play!
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-base font-bold text-stone-900">
              5. Playing Together (PeerJS)
            </h3>
            <p className="mt-1">
              No sign-in or server required. The host creates a room and shares
              the 6-character room code or invite link. Guests just enter a
              nickname to join directly peer-to-peer, and empty seats can be
              filled with AI bots anytime.
            </p>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-stone-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
