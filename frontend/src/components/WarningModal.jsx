import { FiAlertTriangle } from "react-icons/fi";
import Button from "./ui/Button";

const WarningModal = ({
  open,
  title = "Integrity Warning",
  message,
  violationCount = 0,
  maxViolations = 3,
  isNotice = false,
  onContinue,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-md rounded-xl border border-amber-300 bg-white p-6 shadow-xl dark:border-amber-500/40 dark:bg-slate-900">
        <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400 mb-3">
          <FiAlertTriangle size={22} />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {title}
          </h2>
        </div>

        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          {message}
        </p>

        {!isNotice && (
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
            Violations recorded:{" "}
            <span className="font-semibold tabular-nums text-red-600 dark:text-red-400">
              {violationCount} / {maxViolations}
            </span>
          </p>
        )}

        {!isNotice && violationCount === maxViolations && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            Final warning reached. One more violation will automatically submit
            and lock your exam.
          </p>
        )}

        {!isNotice && violationCount > maxViolations ? (
          <p className="mt-4 text-sm font-medium text-red-600 dark:text-red-400">
            Auto-submitting exam…
          </p>
        ) : (
          <Button
            type="button"
            variant="primary"
            onClick={onContinue}
            className="mt-6 w-full"
          >
            Acknowledge &amp; continue
          </Button>
        )}
      </div>
    </div>
  );
};

export default WarningModal;
