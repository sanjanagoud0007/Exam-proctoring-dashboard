import { FiLock } from "react-icons/fi";
import Button from "./ui/Button";

/**
 * Full-screen blocking overlay displayed when the server auto-submits or locks
 * an exam attempt (e.g. after exceeding the violation threshold).
 */
const LockScreen = ({
  open,
  count,
  threshold,
  score,
  maxScore,
  reason = "auto_violation",
  onGoToResults,
}) => {
  if (!open) return null;

  const isTimeout = reason === "timeout";
  const headline = isTimeout
    ? "Time Expired — Exam Submitted"
    : "Exam Locked & Auto-Submitted";

  const body = isTimeout
    ? "The exam deadline was reached. Your saved answers have been submitted automatically."
    : `Your exam was submitted automatically after ${count ?? threshold ?? "multiple"} violations${
        threshold ? ` (limit: ${threshold})` : ""
      }.`;

  return (
    <div
      data-testid="lock-screen"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-md rounded-3xl glass border border-red-500/40 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-500/20 text-red-400">
          <FiLock size={30} />
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">{headline}</h2>
        <p className="text-sm text-slate-300 mb-4">{body}</p>
        {score !== undefined && score !== null && (
          <p className="mb-6 text-base font-semibold text-cyan-300">
            Score: {score}
            {maxScore ? ` / ${maxScore}` : ""}
          </p>
        )}
        <Button onClick={onGoToResults} className="w-full">
          Go to Results
        </Button>
      </div>
    </div>
  );
};

export default LockScreen;
