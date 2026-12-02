import { useContext, useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { FiDownload, FiClock, FiAlertTriangle } from "react-icons/fi";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import { SkeletonCard } from "../components/ui/Skeleton";
import ResultCard from "../components/ResultCard";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { downloadScorecardPdf } from "../utils/pdfReport";

const Result = () => {
  const { user } = useContext(AuthContext);
  const { toast } = useToast();
  const isTeacher = user?.role === "admin" || user?.role === "proctor";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [myAttempts, setMyAttempts] = useState([]);
  const [myLogs, setMyLogs] = useState([]);

  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [examReport, setExamReport] = useState(null);
  const [overview, setOverview] = useState(null);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        if (isTeacher) {
          const [{ data: examList }, { data: overviewData }] = await Promise.all([
            API.get("/exams"),
            API.get("/attempts/analytics"),
          ]);
          if (!active) return;
          const list = Array.isArray(examList) ? examList : [];
          setExams(list);
          setOverview(overviewData);
          if (list.length > 0) {
            setSelectedExamId(list[0]._id);
          }
        } else {
          const [{ data: attemptsData }, { data: logsData }] = await Promise.all([
            API.get("/attempts"),
            API.get("/proctor/mine").catch(() => ({ data: [] })),
          ]);
          if (!active) return;
          setMyAttempts(attemptsData.filter((a) => a.status !== "active"));
          setMyLogs(Array.isArray(logsData) ? logsData : []);
        }
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, "Failed to load results"));
      }
      if (active) setLoading(false);
    };
    init();
    return () => {
      active = false;
    };
  }, [isTeacher]);

  useEffect(() => {
    if (!isTeacher || !selectedExamId) return;

    let active = true;
    API.get(`/analytics/exam/${selectedExamId}`)
      .then(({ data }) => {
        if (active) {
          setExamReport(data);
          setSelectedCandidate(data.candidates?.[0] || null);
        }
      })
      .catch((err) => {
        if (active) toast(getApiErrorMessage(err, "Failed to load exam report"), "error");
      });

    return () => {
      active = false;
    };
  }, [isTeacher, selectedExamId, toast]);

  const handleExportCsv = async () => {
    if (!selectedExamId || exporting) return;
    setExporting(true);
    try {
      const response = await API.get(
        `/analytics/exam/${selectedExamId}/export.csv`,
        { responseType: "blob" }
      );
      const blob = new Blob([response.data], { type: "text/csv;charset=utf-8;" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `exam-${selectedExamId}-report.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast("CSV report exported", "success");
    } catch (err) {
      toast(getApiErrorMessage(err, "CSV export failed"), "error");
    }
    setExporting(false);
  };

  if (loading) {
    return (
      <AppLayout title="Results">
        <div className="grid gap-4 md:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </AppLayout>
    );
  }

  if (error) {
    return (
      <AppLayout title="Results">
        <GlassCard className="p-6 text-sm text-red-600 dark:text-red-400">
          {error}
        </GlassCard>
      </AppLayout>
    );
  }

  if (!isTeacher) {
    return (
      <AppLayout title="My Results">
        <PageHeader
          title="My results"
          subtitle="Submitted scores, submission status, and integrity event history"
        />
        {myAttempts.length === 0 ? (
          <GlassCard className="p-10 text-center text-sm text-slate-500">
            No submitted examinations yet.
          </GlassCard>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {myAttempts.map((attempt) => {
              const examIdStr = attempt.examId?._id || attempt.examId;
              const attemptLogs = myLogs.filter(
                (l) =>
                  (l.attemptId && l.attemptId === attempt._id) ||
                  (l.examId?._id || l.examId) === examIdStr
              );
              return (
                <ResultCard
                  key={attempt._id}
                  attempt={attempt}
                  logs={attemptLogs}
                  studentName={user?.name}
                />
              );
            })}
          </div>
        )}
      </AppLayout>
    );
  }

  const summary = examReport?.summary || {
    submissions: overview?.summary?.totalAttempts ?? 0,
    averageScore: overview?.summary?.averageScore ?? 0,
    totalViolations: overview?.summary?.totalViolations ?? 0,
    autoSubmittedCount: 0,
  };
  const candidates = examReport?.candidates || [];
  const examSummaries = overview?.examSummaries || [];

  return (
    <AppLayout title="Analytics & CSV">
      <PageHeader
        title="Exam analytics & reports"
        subtitle="Inspect per-candidate scores beside ordered violation timelines and export CSV"
        action={
          selectedExamId && (
            <Button
              onClick={handleExportCsv}
              disabled={exporting}
              icon={FiDownload}
            >
              {exporting ? "Exporting…" : "Export CSV"}
            </Button>
          )
        }
      />

      <GlassCard className="mb-6">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
          Select exam
        </label>
        {exams.length === 0 ? (
          <p className="text-sm text-slate-500">No exams created yet.</p>
        ) : (
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="w-full max-w-lg rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {exams.map((ex) => (
              <option key={ex._id} value={ex._id}>
                {ex.title} ({ex.status})
              </option>
            ))}
          </select>
        )}
      </GlassCard>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <StatCard label="Submissions" value={summary.submissions} />
        <StatCard label="Average score" value={summary.averageScore} />
        <StatCard label="Total violations" value={summary.totalViolations} />
        <StatCard label="Auto-submitted" value={summary.autoSubmittedCount ?? 0} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3 mb-6">
        <GlassCard className="lg:col-span-2 overflow-x-auto p-0">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Candidates{examReport?.exam ? ` — ${examReport.exam.title}` : ""}
            </h2>
          </div>

          {candidates.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              No candidate attempts for this exam yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Violations</th>
                  <th className="py-3 px-4 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {candidates.map((c) => {
                  const isSelected = selectedCandidate?.attemptId === c.attemptId;
                  return (
                    <tr
                      key={c.attemptId}
                      onClick={() => setSelectedCandidate(c)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-indigo-50/80 dark:bg-indigo-500/15"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {c.name}
                        </p>
                        <p className="text-xs text-slate-500">{c.email}</p>
                      </td>
                      <td className="py-3 px-4 font-semibold tabular-nums">
                        {c.score} / {c.maxScore}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            c.status === "auto_submitted"
                              ? "danger"
                              : c.submitReason === "timeout"
                                ? "warning"
                                : "success"
                          }
                        >
                          {c.status === "auto_submitted"
                            ? "Auto-submitted"
                            : c.submitReason === "timeout"
                              ? "Timeout"
                              : c.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          {c.violationCount}
                        </span>
                        <span className="text-xs text-slate-500 ml-1">
                          ({c.riskLevel})
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadScorecardPdf({
                              studentName: c.name,
                              examTitle: examReport?.exam?.title || "Exam",
                              score: c.score,
                              maxScore: c.maxScore,
                              riskLevel: c.riskLevel,
                              cheatingScore: c.cheatingScore,
                            });
                          }}
                          className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          Scorecard
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </GlassCard>

        <GlassCard>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1 flex items-center gap-2">
            <FiAlertTriangle className="text-amber-500" size={16} />
            Violation timeline
          </h2>
          {!selectedCandidate ? (
            <p className="text-sm text-slate-500 py-8">
              Click a candidate row to inspect their chronological violation timeline.
            </p>
          ) : (
            <>
              <p className="text-xs text-slate-500 mb-4">
                {selectedCandidate.name} ·{" "}
                {selectedCandidate.violations?.length || 0} event(s)
              </p>
              <div className="max-h-96 overflow-y-auto space-y-2.5">
                {(selectedCandidate.violations || []).length === 0 ? (
                  <p className="text-sm text-slate-500 py-6">
                    Clean attempt — no violations logged.
                  </p>
                ) : (
                  selectedCandidate.violations.map((v, idx) => (
                    <div
                      key={v._id || idx}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          {v.eventType}
                        </span>
                        <span className="text-slate-500 flex items-center gap-1 tabular-nums">
                          <FiClock size={11} />
                          {new Date(v.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 mt-1">
                        {v.description}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </GlassCard>
      </div>

      {examSummaries.length > 0 && (
        <GlassCard className="h-72 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Average score across exams
          </h2>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={examSummaries}>
                <XAxis dataKey="title" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" />
                <Tooltip />
                <Bar dataKey="averageScore" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      )}
    </AppLayout>
  );
};

export default Result;
