import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import Button from "./ui/Button";

export function WarningModal({
  open,
  title,
  message,
  violationCount = 0,
  maxViolations = 3,
  isNotice = false,
  onContinue,
}) {
  const safeMax = Math.max(1, Number(maxViolations) || 3);
  const ratio = Math.min(100, Math.round((violationCount / safeMax) * 100));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          role="alertdialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="surface-card w-full max-w-md overflow-hidden rounded-2xl shadow-elevated"
          >
            <div
              className={`h-1.5 w-full ${
                isNotice ? "bg-indigo-500" : "bg-amber-500"
              }`}
            />

            <div className="p-6">
              <div className="flex items-start gap-3.5">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    isNotice
                      ? "bg-indigo-50 text-indigo-600 ring-1 ring-indigo-500/20 dark:bg-indigo-500/15 dark:text-indigo-400"
                      : "bg-amber-50 text-amber-600 ring-1 ring-amber-500/25 dark:bg-amber-500/15 dark:text-amber-400"
                  }`}
                >
                  {isNotice ? (
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <span
                    className={`inline-block text-[11px] font-bold uppercase tracking-wider ${
                      isNotice
                        ? "text-indigo-600 dark:text-indigo-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {isNotice ? "Proctor Notice" : "Integrity Warning"}
                  </span>
                  <h3 className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {title || (isNotice ? "Message from Proctor" : "Proctoring Alert")}
                  </h3>
                </div>
              </div>

              <p className="mt-3.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                {message}
              </p>

              {!isNotice && (
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-500 dark:text-slate-400">
                      Violation Threshold
                    </span>
                    <span className="font-mono text-amber-600 tabular-nums dark:text-amber-400">
                      {violationCount} / {safeMax}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        ratio >= 80 ? "bg-rose-500" : "bg-amber-500"
                      }`}
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    Reaching the limit automatically locks and submits your examination attempt.
                  </p>
                </div>
              )}

              <div className="mt-6 flex justify-end">
                <Button variant="primary" size="md" className="w-full sm:w-auto" onClick={onContinue}>
                  Return to Exam
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default WarningModal;
