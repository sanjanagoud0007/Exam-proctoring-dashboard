import { useEffect, useState, useRef } from "react";

/**
 * Server-synchronized countdown timer.
 * Uses `deadlineAt` + `serverOffsetMs` (= serverNow - clientNow) so reloads
 * and client clock skew cannot reset or extend exam time.
 * Falls back to `duration` (minutes) only if `deadlineAt` is not provided.
 */
const Timer = ({
  deadlineAt,
  serverOffsetMs = 0,
  duration = 0,
  onExpire,
  disabled = false,
}) => {
  const expiredRef = useRef(false);
  const fallbackDeadlineRef = useRef(null);

  if (!deadlineAt && !fallbackDeadlineRef.current && duration > 0) {
    fallbackDeadlineRef.current = Date.now() + duration * 60 * 1000;
  }

  const getRemainingSeconds = () => {
    const targetMs = deadlineAt
      ? new Date(deadlineAt).getTime()
      : fallbackDeadlineRef.current || Date.now();
    const serverAdjustedNow = Date.now() + (serverOffsetMs || 0);
    return Math.max(0, Math.ceil((targetMs - serverAdjustedNow) / 1000));
  };

  const [remaining, setRemaining] = useState(getRemainingSeconds);

  useEffect(() => {
    expiredRef.current = false;
    setRemaining(getRemainingSeconds());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadlineAt, serverOffsetMs, duration]);

  useEffect(() => {
    if (disabled) return;

    const tick = () => {
      const secs = getRemainingSeconds();
      setRemaining(secs);
      if (secs <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpire?.();
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadlineAt, serverOffsetMs, duration, disabled, onExpire]);

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const urgent = remaining < 300;

  return (
    <div
      data-testid="exam-timer"
      className={`rounded-xl px-4 py-2 font-mono text-sm font-semibold tabular-nums ${
        urgent
          ? "bg-red-500/20 text-red-300 border border-red-500/40 animate-pulse"
          : "bg-indigo-500/20 text-indigo-200 border border-indigo-500/30"
      }`}
    >
      {minutes}:{seconds.toString().padStart(2, "0")}
    </div>
  );
};

export default Timer;
