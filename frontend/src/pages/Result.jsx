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

  // Staff analytics state
  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [examReport, setExamReport] = useState(null);
  const [overview, setOverview] = useState(null);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [exporting, setExporting] = useState(false);

  // Initial load
  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      setError("");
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

  // Load detailed exam analytics when selectedExamId changes
  useEffect(() => {
    if (!isTeacher || !selectedExamId) {
      setExamReport(null);
      setSelectedCandidate(null);
      return;
    }

    let active = true;
    setSelectedCandidate(null);
    API.get(`/analytics/exam/${selectedExamId}`)
      .then(({ data }) => {
        if (active) {
          setExamReport(data);
          if (data.candidates?.length > 0) {
            setSelectedCandidate(data.candidates[0]);
          }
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
      toast("CSV exported", "success");
    } catch (err) {
      toast(getApiErrorMessage(err, "CSV export failed"), "error");
    }
    setExporting(false);
  };

  if (loading) {
    return (
      <AppLayout title="Results">
        <div className="grid gap-6 md:grid-cols-3">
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
        <GlassCard className="p-6 text-red-400">{error}</GlassCard>
      </AppLayout>
    );
  }

  // ── Student results view ───────────────────────────────────────────────────
  if (!isTeacher) {
    return (
      <AppLayout title="Results">
        <PageHeader title="My results" subtitle="Scores and integrity reports" />
        <div>
          {myAttempts.length === 0 ? (
            <GlassCard className="p-8 text-center text-slate-400">
              No submitted exams yet.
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
        </div>
      </AppLayout>
    );
  }

  // ── Proctor / Admin exam analytics & CSV export view ───────────────────────
  const summary = examReport?.summary || {
    submissions: overview?.summary?.totalAttempts ?? 0,
    averageScore: overview?.summary?.averageScore ?? 0,
    totalViolations: overview?.summary?.totalViolations ?? 0,
    autoSubmittedCount: 0,
  };
  const candidates = examReport?.candidates || [];
  const examSummaries = overview?.examSummaries || [];

  return (
    <AppLayout title="Analytics">
      <PageHeader
        title="Results & analytics"
        subtitle="Candidate scores, violation timelines, and CSV export"
        action={
          selectedExamId && (
            <Button
              onClick={handleExportCsv}
              disabled={exporting}
              className="flex items-center gap-2"
            >
              <FiDownload size={16} />
              {exporting ? "Exporting…" : "Export CSV"}
            </Button>
          )
        }
      />

      {/* Exam selector dropdown */}
      <GlassCard className="mb-6">
        <label className="block text-sm font-medium text-slate-400 mb-2">
          Select Exam
        </label>
        {exams.length === 0 ? (
          <p className="text-sm text-slate-500">No exams created yet.</p>
        ) : (
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="w-full max-w-lg rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm text-white"
          >
            {exams.map((ex) => (
              <option key={ex._id} value={ex._id}>
                {ex.title} ({ex.status})
              </option>
            ))}
          </select>
        )}
      </GlassCard>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <StatCard label="Submissions" value={summary.submissions} />
        <StatCard label="Average score" value={summary.averageScore} />
        <StatCard label="Total violations" value={summary.totalViolations} />
        <StatCard
          label="Auto-submitted"
          value={summary.autoSubmittedCount ?? 0}
        />
      </div>

      {/* Candidate results table + per-candidate violation timeline */}
      <div className="grid gap-8 lg:grid-cols-3 mb-8">
        <GlassCard className="lg:col-span-2 overflow-x-auto">
          <h2 className="font-semibold mb-4">
            Candidates{examReport?.exam ? ` — ${examReport.exam.title}` : ""}
          </h2>
          {candidates.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No candidate attempts for this exam yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700">
                  <th className="py-2 pr-4">Candidate</th>
                  <th className="py-2 pr-4">Score</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Violations</th>
                  <th className="py-2">PDF</th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => {
                  const isSelected = selectedCandidate?.attemptId === c.attemptId;
                  return (
                    <tr
                      key={c.attemptId}
                      onClick={() => setSelectedCandidate(c)}
                      className={`border-b border-slate-800 cursor-pointer transition ${
                        isSelected
                          ? "bg-indigo-500/15"
                          : "hover:bg-slate-800/50"
                      }`}
                    >
                      <td className="py-3 pr-4">
                        <p className="font-medium text-white">{c.name}</p>
                        <p className="text-xs text-slate-400">{c.email}</p>
                      </td>
                      <td className="py-3 pr-4 font-semibold">
                        {c.score} / {c.maxScore}
                      </td>
                      <td className="py-3 pr-4">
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
                      <td className="py-3 pr-4">
                        <span className="text-amber-400 font-semibold">
                          {c.violationCount}
                        </span>
                        <span className="text-xs text-slate-500 ml-1">
                          ({c.riskLevel})
                        </span>
                      </td>
                      <td className="py-3">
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
                          className="text-xs text-cyan-400 hover:underline"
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

        {/* Violation Timeline Panel */}
        <GlassCard>
          <h2 className="font-semibold mb-1 flex items-center gap-2">
            <FiAlertTriangle className="text-amber-400" />
            Violation timeline
          </h2>
          {!selectedCandidate ? (
            <p className="text-sm text-slate-500 py-8">
              Click a candidate row to inspect their violation timeline.
            </p>
          ) : (
            <>
              <p className="text-xs text-slate-400 mb-4">
                {selectedCandidate.name} · {selectedCandidate.violations?.length || 0}{" "}
                event(s)
              </p>
              <div className="max-h-96 overflow-y-auto space-y-2.5">
                {(selectedCandidate.violations || []).length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Clean attempt — no violations logged.
                  </p>
                ) : (
                  selectedCandidate.violations.map((v, idx) => (
                    <div
                      key={v._id || idx}
                      className="rounded-xl bg-slate-900/70 p-3 border border-slate-800 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-amber-400">
                          {v.eventType}
                        </span>
                        <span className="text-slate-500 flex items-center gap-1">
                          <FiClock size={11} />
                          {new Date(v.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-slate-300 mt-1">{v.description}</p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </GlassCard>
      </div>

      {examSummaries.length > 0 && (
        <GlassCard className="h-72">
          <h2 className="font-semibold mb-4">Average scores by exam</h2>
          <ResponsiveContainer width="100%" height="85%">
            <BarChart data={examSummaries}>
              <XAxis dataKey="title" stroke="#94a3b8" fontSize={10} />
              <YAxis stroke="#94a3b8" />
              <Tooltip />
              <Bar dataKey="averageScore" fill="#22d3ee" />
            </BarChart>
          </ResponsiveContainer>
        </GlassCard>
      )}
    </AppLayout>
  );
};

export default Result;
