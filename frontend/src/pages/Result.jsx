import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  Clock,
  Download,
  FileSpreadsheet,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import ResultCard from "../components/ResultCard";
import { SkeletonCard } from "../components/ui/Skeleton";

export default function Result() {
  const { user } = useContext(AuthContext);
  const { toast } = useToast();
  const isStaff = user?.role === "admin" || user?.role === "proctor";

  // Student view state
  const [attempts, setAttempts] = useState([]);
  const [myLogs, setMyLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Staff analytics view state
  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [report, setReport] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState("score");
  const [sortAsc, setSortAsc] = useState(false);

  const loadExamReport = useCallback(
    async (examId) => {
      if (!examId) return;
      setLoadingReport(true);
      try {
        const { data } = await API.get(`/analytics/exam/${examId}`);
        setReport(data);
        setSelectedCandidateId(data?.candidates?.[0]?.attemptId || null);
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to load exam report.");
      } finally {
        setLoadingReport(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    let active = true;

    if (!isStaff) {
      Promise.all([API.get("/attempts"), API.get("/proctor/mine")])
        .then(([attRes, logRes]) => {
          if (!active) return;
          setAttempts(Array.isArray(attRes.data) ? attRes.data : []);
          setMyLogs(Array.isArray(logRes.data) ? logRes.data : []);
        })
        .catch((err) => {
          if (!active) return;
          toast.error(err.response?.data?.message || "Failed to load results.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      API.get("/exams")
        .then((res) => {
          if (!active) return;
          const list = Array.isArray(res.data) ? res.data : [];
          setExams(list);
          if (list.length > 0) {
            setSelectedExamId(list[0]._id);
            loadExamReport(list[0]._id);
          }
        })
        .catch((err) => {
          if (!active) return;
          toast.error(err.response?.data?.message || "Failed to load exams.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [isStaff, loadExamReport, toast]);

  const handleExportCsv = async () => {
    if (!selectedExamId) return;
    try {
      const response = await API.get(
        `/analytics/exam/${selectedExamId}/export.csv`,
        { responseType: "blob" }
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `exam-${selectedExamId}-results.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("CSV report downloaded.");
    } catch {
      toast.error("Failed to export CSV report.");
    }
  };

  const logsByExam = useMemo(() => {
    const map = new Map();
    myLogs.forEach((log) => {
      const id = String(log.examId?._id || log.examId);
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(log);
    });
    return map;
  }, [myLogs]);

  const candidates = useMemo(() => {
    const list = report?.candidates || [];
    const q = search.trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (c) =>
            c.name?.toLowerCase().includes(q) ||
            c.email?.toLowerCase().includes(q)
        )
      : list;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === "name") {
        cmp = String(a.name || "").localeCompare(String(b.name || ""));
      } else if (sortField === "violations") {
        cmp = (a.violationCount || 0) - (b.violationCount || 0);
      } else {
        cmp = (Number(a.score) || 0) - (Number(b.score) || 0);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [report, search, sortField, sortAsc]);

  const selectedCandidate = useMemo(
    () =>
      candidates.find((c) => c.attemptId === selectedCandidateId) ||
      candidates[0] ||
      null,
    [candidates, selectedCandidateId]
  );

  // ──────────────────────── STUDENT RESULTS VIEW ────────────────────────
  if (!isStaff) {
    const completed = attempts.filter((a) => a.status && a.status !== "active");
    return (
      <AppLayout title="My Results">
        <PageHeader
          title="My Examination Results"
          subtitle="View graded scores, violation logs, and download official PDF scorecards."
        />

        {loading ? (
          <div className="space-y-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : completed.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No completed results yet"
            description="Once you submit an exam, your score breakdown and downloadable PDF scorecard appear here."
          />
        ) : (
          <div className="space-y-4">
            {completed.map((attempt) => {
              const examKey = String(attempt.examId?._id || attempt.examId);
              const logs = logsByExam.get(examKey) || [];
              return (
                <ResultCard
                  key={attempt._id}
                  attempt={attempt}
                  logs={logs}
                  studentName={user?.name || "Student"}
                />
              );
            })}
          </div>
        )}
      </AppLayout>
    );
  }

  // ──────────────────────── STAFF ANALYTICS & CSV VIEW ────────────────────────
  return (
    <AppLayout title="Results & Analytics">
      <PageHeader
        title="Exam Results & Candidate Analytics"
        subtitle="Inspect per-exam scores, violation timelines, and download injection-safe CSV reports."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedExamId}
              onChange={(e) => {
                setSelectedExamId(e.target.value);
                loadExamReport(e.target.value);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {exams.length === 0 && <option value="">No exams available</option>}
              {exams.map((ex) => (
                <option key={ex._id} value={ex._id}>
                  {ex.title}
                </option>
              ))}
            </select>

            <Button
              variant="primary"
              size="md"
              icon={Download}
              disabled={!selectedExamId}
              onClick={handleExportCsv}
            >
              Export CSV
            </Button>
          </div>
        }
      />

      {loading || loadingReport ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : !report ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No analytics data available"
          description="Publish an exam and collect student submissions to generate detailed reports."
        />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Submissions"
              value={report.summary?.submissions ?? 0}
              icon={Users}
              accentColor="indigo"
            />
            <StatCard
              label="Average Score"
              value={report.summary?.averageScore ?? 0}
              icon={BarChart3}
              accentColor="emerald"
              trend={`Out of ${report.exam?.maxScore ?? 0}`}
            />
            <StatCard
              label="Violations Logged"
              value={report.summary?.totalViolations ?? 0}
              icon={ShieldAlert}
              accentColor="amber"
            />
            <StatCard
              label="Auto-Submitted"
              value={report.summary?.autoSubmittedCount ?? 0}
              icon={AlertTriangle}
              accentColor="rose"
              trend={`Limit T = ${report.exam?.maxViolations ?? 3}`}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Candidate Ledger Table */}
            <GlassCard className="overflow-hidden xl:col-span-7">
              <div className="flex flex-col gap-3 border-b border-slate-200/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Candidate Performance
                </h2>
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter candidate..."
                    className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {candidates.length === 0 ? (
                <p className="p-6 text-xs text-slate-500">
                  No candidate submissions match your filter.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSortField("name");
                              setSortAsc((v) => !v);
                            }}
                            className="inline-flex items-center gap-1"
                          >
                            Candidate <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSortField("score");
                              setSortAsc((v) => !v);
                            }}
                            className="inline-flex items-center gap-1"
                          >
                            Score <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSortField("violations");
                              setSortAsc((v) => !v);
                            }}
                            className="inline-flex items-center gap-1"
                          >
                            Flags <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {candidates.map((cand) => {
                        const active =
                          selectedCandidate?.attemptId === cand.attemptId;
                        const pct = cand.maxScore
                          ? Math.round((cand.score / cand.maxScore) * 100)
                          : 0;
                        return (
                          <tr
                            key={cand.attemptId}
                            onClick={() => setSelectedCandidateId(cand.attemptId)}
                            className={`cursor-pointer transition ${
                              active
                                ? "bg-indigo-50/70 dark:bg-indigo-500/10"
                                : "hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
                            }`}
                          >
                            <td className="px-4 py-3">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {cand.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {cand.email}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                  {cand.score}/{cand.maxScore}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  ({pct}%)
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono font-semibold text-amber-600 dark:text-amber-400">
                              {cand.violationCount}
                            </td>
                            <td className="px-4 py-3">
                              <Badge
                                variant={
                                  cand.status === "auto_submitted"
                                    ? "danger"
                                    : "success"
                                }
                              >
                                {cand.status === "auto_submitted"
                                  ? "Auto-Locked"
                                  : cand.status}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </GlassCard>

            {/* Candidate Timeline Inspector */}
            <GlassCard className="p-5 xl:col-span-5">
              {!selectedCandidate ? (
                <p className="text-xs text-slate-500">
                  Select a candidate row to inspect their violation timeline.
                </p>
              ) : (
                <div>
                  <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 pb-4 dark:border-slate-800">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {selectedCandidate.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {selectedCandidate.email}
                      </p>
                    </div>
                    <Badge
                      variant={
                        selectedCandidate.riskLevel === "High Risk"
                          ? "danger"
                          : selectedCandidate.riskLevel === "Medium Risk"
                            ? "warning"
                            : "success"
                      }
                    >
                      {selectedCandidate.riskLevel}
                    </Badge>
                  </div>

                  <div className="mt-4">
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Violation Timeline ({selectedCandidate.violations?.length || 0})
                    </h4>

                    {!selectedCandidate.violations?.length ? (
                      <p className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 text-xs font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                        Clean attempt — zero proctoring violations triggered.
                      </p>
                    ) : (
                      <ol className="relative ml-2.5 max-h-80 space-y-4 overflow-y-auto border-l border-slate-200 pl-4 pr-1 dark:border-slate-800">
                        {selectedCandidate.violations.map((v, i) => (
                          <li key={v._id || i} className="relative text-xs">
                            <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-4 ring-white dark:ring-[#0f1523]" />
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {v.eventType}
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
                                <Clock className="h-3 w-3" />
                                {v.timestamp
                                  ? new Date(v.timestamp).toLocaleTimeString()
                                  : ""}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                              {v.description}
                            </p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              )}
            </GlassCard>
          </div>
        </>
      )}
    </AppLayout>
  );
}
