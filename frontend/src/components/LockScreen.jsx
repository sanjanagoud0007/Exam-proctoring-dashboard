import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Lock, ShieldX } from "lucide-react";
import Button from "./ui/Button";

export function LockScreen({
  open,
  count = 0,
  threshold = 3,
  score,
  maxScore,
  reason,
  message,
  onGoToResults,
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-testid="lock-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="surface-card w-full max-w-md overflow-hidden rounded-2xl shadow-elevated"
          >
            <div className="h-1.5 w-full bg-rose-600" />
            <div className="p-7 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-500/25 dark:bg-rose-500/15 dark:text-rose-400">
                {reason === "terminated" ? (
                  <ShieldX className="h-7 w-7" aria-hidden="true" />
                ) : (
                  <Lock className="h-7 w-7" aria-hidden="true" />
                )}
              </div>

              <span className="mt-4 inline-block rounded-full border border-rose-200 bg-rose-50 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                Attempt Locked
              </span>

              <h2 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">
                {reason === "terminated"
                  ? "Session Terminated by Proctor"
                  : "Examination Auto-Submitted"}
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {message ||
                  `Your examination session exceeded the violation threshold (${count} / ${threshold}) and has been locked and submitted to the server.`}
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-left dark:border-slate-800 dark:bg-slate-900/70">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Violations
                  </p>
                  <p className="mt-0.5 font-mono text-base font-bold text-rose-600 tabular-nums dark:text-rose-400">
                    {count} / {threshold}
                  </p>
                </div>
                {typeof score === "number" && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Recorded Score
                    </p>
                    <p className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                      {score}
                      {typeof maxScore === "number" ? ` / ${maxScore}` : ""}
                    </p>
                  </div>
                )}
              </div>

              <Button
                variant="primary"
                size="lg"
                className="mt-6 w-full"
                onClick={onGoToResults}
              >
                View Results & Report
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default LockScreen;
