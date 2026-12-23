import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

interface TurnTimerBarProps {
  turnDeadline: number | null;
  totalSeconds: number;
  isMyTurn: boolean;
}

export const TurnTimerBar: React.FC<TurnTimerBarProps> = ({
  turnDeadline,
  totalSeconds,
  isMyTurn,
}) => {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    turnDeadline ? Math.max(0, turnDeadline - Date.now()) : 0
  );
  const lastTickSecondRef = useRef<number | null>(null);

  useEffect(() => {
    if (!turnDeadline || totalSeconds <= 0) {
      setRemainingMs(0);
      lastTickSecondRef.current = null;
      return;
    }

    const update = () => {
      const left = Math.max(0, turnDeadline - Date.now());
      setRemainingMs(left);

      const sec = Math.ceil(left / 1000);
      if (
        isMyTurn &&
        sec > 0 &&
        sec <= 5 &&
        lastTickSecondRef.current !== sec
      ) {
        lastTickSecondRef.current = sec;
        soundEngine.playTimerTick();
      }
    };

    update();
    const id = window.setInterval(update, 120);
    return () => window.clearInterval(id);
  }, [turnDeadline, totalSeconds, isMyTurn]);

  if (!turnDeadline || totalSeconds <= 0) {
    return null;
  }

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const pct = Math.max(0, Math.min(100, (remainingMs / (totalSeconds * 1000)) * 100));
  const isUrgent = secondsLeft <= 5;
  const isWarning = secondsLeft > 5 && secondsLeft <= 12;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${mins}:${secs.toString().padStart(2, '0')}`;

  return (
    <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-[76px] sm:min-w-[130px]">
      <Clock
        className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
          isUrgent
            ? 'text-rose-600'
            : isWarning
              ? 'text-amber-600'
              : 'text-emerald-700'
        }`}
        aria-hidden="true"
      />
      <div className="flex-1 min-w-[32px] sm:min-w-[64px]">
        <div className="h-2 w-full rounded-full bg-stone-200 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-150 ${
              isUrgent
                ? 'bg-rose-500'
                : isWarning
                  ? 'bg-amber-500'
                  : 'bg-emerald-600'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <span
        className={`font-mono-tabular text-xs font-bold whitespace-nowrap shrink-0 ${
          isUrgent
            ? 'text-rose-700'
            : isWarning
              ? 'text-amber-700'
              : 'text-stone-700'
        }`}
      >
        {formatted}
      </span>
    </div>
  );
};
