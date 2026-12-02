import { useState } from "react";
import Badge from "./ui/Badge";
import { downloadScorecardPdf } from "../utils/pdfReport";

const formatSubmitType = (attempt) => {
  if (attempt.status === "auto_submitted" || attempt.submitReason === "auto_violation") {
    return { label: "Auto-submitted (violations)", variant: "danger" };
  }
  if (attempt.submitReason === "timeout") {
    return { label: "Timeout", variant: "warning" };
  }
  return { label: "Manual submission", variant: "success" };
};

const ResultCard = ({ attempt, logs = [], studentName }) => {
  const [showLogs, setShowLogs] = useState(false);
  const exam = attempt.examId;
  const maxScore = attempt.maxScore || exam?.questionCount || exam?.questions?.length || "—";
  const submitInfo = formatSubmitType(attempt);
  const vCount = attempt.violationCount ?? logs.length ?? 0;

  return (
    <div className="rounded-2xl border border-slate-700 bg-white/10 p-5 backdrop-blur-xl flex flex-col justify-between gap-3">
      <div>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold text-cyan-400">
            {exam?.title || "Exam"}
          </h3>
          <Badge variant={submitInfo.variant}>{submitInfo.label}</Badge>
        </div>

        <p className="mt-3 text-slate-300">
          Score:{" "}
          <span className="font-bold text-white">
            {attempt.score ?? 0} / {maxScore}
          </span>
        </p>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
          <span>
            Violations: <strong className="text-amber-400">{vCount}</strong>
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

      <div className="pt-2 border-t border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowLogs((s) => !s)}
          className="text-xs text-indigo-400 hover:underline"
        >
          {showLogs
            ? "Hide violations"
            : `View violations (${logs.length})`}
        </button>

        <button
          type="button"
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
          className="text-xs text-cyan-400 hover:underline"
        >
          Download PDF
        </button>
      </div>

      {showLogs && (
        <div className="mt-2 max-h-40 overflow-y-auto space-y-1.5 border-t border-slate-800 pt-2">
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">No violations recorded.</p>
          ) : (
            logs.map((log, idx) => (
              <div
                key={log._id || idx}
                className="text-xs rounded-lg bg-slate-900/70 p-2 border border-slate-800"
              >
                <span className="font-semibold text-amber-400">
                  {log.eventType}
                </span>
                {" — "}
                <span className="text-slate-300">{log.description}</span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {new Date(log.timestamp).toLocaleString()}
                </p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default ResultCard;
