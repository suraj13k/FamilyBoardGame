import React, { useState } from 'react';
import { Trash2, Trophy } from 'lucide-react';
import { LeaderboardEntry } from '../game/types';

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  onClear: () => void;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  entries,
  onClear,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-stone-200">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-stone-900">
            Family Leaderboard
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Wins, games played, and sequences saved locally in this browser.
          </p>
        </div>

        {entries.length > 0 && (
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <>
                <span className="text-xs font-medium text-rose-700">
                  Clear all scores?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    setConfirmClear(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Yes, Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-stone-100 border border-stone-300 text-stone-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Scores
              </button>
            )}
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-white border border-stone-200 p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center mb-3">
            <Trophy className="w-6 h-6 text-amber-600" />
          </div>
          <h2 className="font-display text-lg font-bold text-stone-900">
            No games recorded yet
          </h2>
          <p className="mt-1 text-sm text-stone-600 max-w-md mx-auto">
            Finish a game of Family Board Game and every human player’s wins and
            sequences will appear right here.
          </p>
        </div>
      ) : (
        <div className="mt-6 rounded-2xl bg-white border border-stone-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/80 text-xs font-semibold text-stone-600">
                  <th className="py-3.5 pl-5 pr-3 w-14">Rank</th>
                  <th className="py-3.5 px-3">Player</th>
                  <th className="py-3.5 px-3 text-right">Wins</th>
                  <th className="py-3.5 px-3 text-right">Games</th>
                  <th className="py-3.5 px-3 text-right">Win Rate</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">Sequences</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm">
                {entries.map((entry, idx) => {
                  const winRate =
                    entry.gamesPlayed > 0
                      ? Math.round((entry.wins / entry.gamesPlayed) * 100)
                      : 0;
                  return (
                    <tr
                      key={entry.nickname}
                      className="hover:bg-amber-50/35 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono-tabular font-bold text-stone-500">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-3 font-semibold text-stone-900">
                        {entry.nickname}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular font-bold text-emerald-700">
                        {entry.wins}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-stone-700">
                        {entry.gamesPlayed}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono-tabular text-stone-700">
                        {winRate}%
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right font-mono-tabular text-stone-700">
                        {entry.sequencesCompleted}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
