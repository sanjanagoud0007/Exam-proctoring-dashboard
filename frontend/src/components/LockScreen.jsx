import { FiLock } from "react-icons/fi";
import Button from "./ui/Button";

/**
 * Full-screen blocking overlay displayed when the server auto-submits or locks
 * an exam attempt (e.g. after exceeding the violation threshold or proctor action).
 */
const LockScreen = ({
  open,
  count,
  threshold,
  score,
  maxScore,
  reason = "auto_violation",
  message: customMessage,
  onGoToResults,
}) => {
  if (!open) return null;

  const isTimeout = reason === "timeout";
  const headline = isTimeout
    ? "Time Expired — Exam Submitted"
    : "Exam Locked & Auto-Submitted";

  const body =
    customMessage ||
    (isTimeout
      ? "The exam deadline was reached. Your saved answers have been submitted automatically."
      : `Your exam was submitted automatically after ${count ?? threshold ?? "multiple"} violations${
          threshold ? ` (limit: ${threshold})` : ""
        }.`);

  return (
    <div
      data-testid="lock-screen"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-xl border border-red-500/40 bg-white p-7 text-center shadow-2xl dark:bg-slate-900">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
          <FiLock size={24} />
        </div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
          {headline}
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 mb-4">
          {body}
        </p>
        {score !== undefined && score !== null && (
          <p className="mb-5 text-base font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
            Score: {score}
            {maxScore ? ` / ${maxScore}` : ""}
          </p>
        )}
        <Button onClick={onGoToResults} className="w-full">
          View Results
        </Button>
      </div>
    </div>
  );
};

export default LockScreen;
