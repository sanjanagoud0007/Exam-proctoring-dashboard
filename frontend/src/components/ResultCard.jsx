import { useState } from "react";
import { ChevronDown, Download, ShieldAlert, Trophy } from "lucide-react";
import { downloadScorecardPdf } from "../utils/pdfReport";
import GlassCard from "./ui/GlassCard";
import Badge from "./ui/Badge";
import Button from "./ui/Button";

export function ResultCard({ attempt, logs = [], studentName = "Student" }) {
  const [expanded, setExpanded] = useState(false);

  const score = Number(attempt?.score) || 0;
  const maxScore = Number(attempt?.maxScore) || 1;
  const pct = Math.max(0, Math.min(100, Math.round((score / maxScore) * 100)));
  const passed = pct >= 40;
  const examTitle = attempt?.examId?.title || "Assessment";
  const risk = attempt?.riskLevel || "Low Risk";

  const handleDownload = () => {
    downloadScorecardPdf({
      studentName,
      examTitle,
      score,
      maxScore,
      riskLevel: risk,
      cheatingScore: attempt?.cheatingScore ?? 0,
      violations: logs,
    });
  };

  return (
    <GlassCard hover className="p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                attempt?.status === "auto_submitted" ? "danger" : "success"
              }
            >
              {attempt?.status === "auto_submitted"
                ? "Auto-Locked"
                : "Submitted"}
            </Badge>
            <Badge variant={passed ? "info" : "warning"}>
              {passed ? "Passed" : "Below 40%"}
            </Badge>
            <span className="text-xs text-slate-400">
              {attempt?.submittedAt || attempt?.createdAt
                ? new Date(
                    attempt.submittedAt || attempt.createdAt
                  ).toLocaleDateString()
                : ""}
            </span>
          </div>

          <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            {examTitle}
          </h3>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="font-mono text-xl font-bold text-slate-900 tabular-nums dark:text-white">
              {score} / {maxScore}
            </p>
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {pct}% score
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
            <Trophy className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Score progress bar */}
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            passed ? "bg-indigo-600 dark:bg-indigo-400" : "bg-rose-500"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3.5 text-xs dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
            {attempt?.violationCount ?? logs.length} violation(s)
          </span>
          <span className="font-semibold">Risk: {risk}</span>
        </div>

        <div className="flex items-center gap-2">
          {logs.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? "Hide Logs" : `View Logs (${logs.length})`}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  expanded ? "rotate-180" : ""
                }`}
              />
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            icon={Download}
            onClick={handleDownload}
          >
            PDF Scorecard
          </Button>
        </div>
      </div>

      {expanded && logs.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
          {logs.map((log, i) => (
            <div
              key={log._id || i}
              className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div>
                <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                  {log.eventType}
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {log.description}
                </p>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {log.timestamp
                  ? new Date(log.timestamp).toLocaleTimeString()
                  : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}

export default ResultCard;
