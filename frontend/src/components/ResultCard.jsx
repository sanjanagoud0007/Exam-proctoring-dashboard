import { useState } from "react";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import GlassCard from "./ui/GlassCard";
import { downloadScorecardPdf } from "../utils/pdfReport";

const formatSubmitType = (attempt) => {
  if (
    attempt.status === "auto_submitted" ||
    attempt.submitReason === "auto_violation"
  ) {
    return { label: "Auto-submitted", variant: "danger" };
  }
  if (attempt.submitReason === "timeout") {
    return { label: "Timeout", variant: "warning" };
  }
  return { label: "Submitted", variant: "success" };
};

const ResultCard = ({ attempt, logs = [], studentName }) => {
  const [showLogs, setShowLogs] = useState(false);
  const exam = attempt.examId;
  const maxScore =
    attempt.maxScore || exam?.questionCount || exam?.questions?.length || "—";
  const submitInfo = formatSubmitType(attempt);
  const vCount = attempt.violationCount ?? logs.length ?? 0;

  return (
    <GlassCard className="flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {exam?.title || "Exam"}
          </h3>
          <Badge variant={submitInfo.variant}>{submitInfo.label}</Badge>
        </div>

        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          Score:{" "}
          <span className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {attempt.score ?? 0} / {maxScore}
          </span>
        </p>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Violations:{" "}
            <strong className="text-amber-600 dark:text-amber-400 tabular-nums">
              {vCount}
            </strong>
          </span>
          <span>Risk: {attempt.riskLevel || "Low Risk"}</span>
          <span>Cheating score: {attempt.cheatingScore ?? 0}</span>
        </div>

        <p className="mt-2 text-xs text-slate-500">
          Submitted:{" "}
          {new Date(
            attempt.submittedAt || attempt.endTime || attempt.updatedAt
          ).toLocaleString()}
        </p>
      </div>

      <div className="border-t border-slate-200 pt-3 flex items-center justify-between gap-2 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setShowLogs((s) => !s)}
          className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
        >
          {showLogs ? "Hide violations" : `View violations (${logs.length})`}
        </button>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            downloadScorecardPdf({
              studentName: studentName || "Student",
              examTitle: exam?.title || "Exam",
              score: attempt.score ?? 0,
              maxScore,
              riskLevel: attempt.riskLevel,
              cheatingScore: attempt.cheatingScore ?? 0,
            })
          }
        >
          Download PDF
        </Button>
      </div>

      {showLogs && (
        <div className="max-h-44 overflow-y-auto space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">No violations recorded.</p>
          ) : (
            logs.map((log, idx) => (
              <div
                key={log._id || idx}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60"
              >
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  {log.eventType}
                </span>
                {" — "}
                <span className="text-slate-700 dark:text-slate-300">
                  {log.description}
                </span>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {new Date(log.timestamp).toLocaleString()}
                </p>
              </div>
            ))
          )}
        </div>
      )}
    </GlassCard>
  );
};

export default ResultCard;
