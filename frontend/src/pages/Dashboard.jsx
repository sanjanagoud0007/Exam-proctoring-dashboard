import { useContext, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  PlayCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonCard } from "../components/ui/Skeleton";

function getExamScheduleStatus(exam, attempt, nowMs) {
  if (attempt && attempt.status === "active") return "in_progress";
  if (attempt && attempt.status !== "active") return "completed";
  const startMs = exam.startTime ? new Date(exam.startTime).getTime() : null;
  const endMs = exam.endTime ? new Date(exam.endTime).getTime() : null;
  if (startMs && nowMs < startMs) return "upcoming";
  if (endMs && nowMs > endMs) return "expired";
  return "ready";
}

function CompletionRing({ percentage }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 84 84" aria-hidden="true">
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          className="text-slate-200 dark:text-slate-800"
        />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="text-indigo-600 transition-all duration-500 dark:text-indigo-400"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-lg font-bold text-slate-900 tabular-nums dark:text-white">
          {clamped}%
        </span>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();

  const [exams, setExams] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([API.get("/exams/student"), API.get("/attempts")])
      .then(([examRes, attemptRes]) => {
        if (!active) return;
        setExams(Array.isArray(examRes.data) ? examRes.data : []);
        setAttempts(Array.isArray(attemptRes.data) ? attemptRes.data : []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || "Failed to load dashboard data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const attemptByExam = useMemo(() => {
    const map = new Map();
    attempts.forEach((a) => {
      const id = a.examId?._id || a.examId;
      if (id) map.set(String(id), a);
    });
    return map;
  }, [attempts]);

  const enrichedExams = useMemo(
    () =>
      exams.map((exam) => {
        const attempt = attemptByExam.get(String(exam._id));
        const scheduleStatus = getExamScheduleStatus(exam, attempt, nowMs);
        return { ...exam, attempt, scheduleStatus };
      }),
    [exams, attemptByExam, nowMs]
  );

  const completedAttempts = useMemo(
    () => attempts.filter((a) => a.status && a.status !== "active"),
    [attempts]
  );

  const avgScore = useMemo(() => {
    if (completedAttempts.length === 0) return 0;
    const totalPct = completedAttempts.reduce((sum, a) => {
      const max = a.maxScore || 1;
      return sum + ((Number(a.score) || 0) / max) * 100;
    }, 0);
    return Math.round(totalPct / completedAttempts.length);
  }, [completedAttempts]);

  const completionPct = useMemo(() => {
    if (exams.length === 0) return 0;
    return Math.round((completedAttempts.length / exams.length) * 100);
  }, [exams.length, completedAttempts.length]);

  const readyExam = useMemo(
    () =>
      enrichedExams.find(
        (e) => e.scheduleStatus === "in_progress" || e.scheduleStatus === "ready"
      ),
    [enrichedExams]
  );

  const filteredExams = useMemo(() => {
    return enrichedExams.filter((e) => {
      const matchesQuery =
        !search.trim() ||
        e.title?.toLowerCase().includes(search.trim().toLowerCase()) ||
        e.description?.toLowerCase().includes(search.trim().toLowerCase());
      if (!matchesQuery) return false;
      if (filter === "all") return true;
      if (filter === "ready") {
        return e.scheduleStatus === "ready" || e.scheduleStatus === "in_progress";
      }
      return e.scheduleStatus === filter;
    });
  }, [enrichedExams, search, filter]);

  return (
    <AppLayout title="Student Dashboard">
      <PageHeader
        title={`Welcome back, ${user?.name || "Student"}`}
        subtitle="Track scheduled assessments, review integrity guidelines, and launch active proctored exams."
        action={
          readyExam && (
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate(`/exam/${readyExam._id}`)}
              icon={PlayCircle}
            >
              {readyExam.scheduleStatus === "in_progress"
                ? "Resume Active Exam"
                : "Launch Ready Exam"}
            </Button>
          )
        }
      />

      {error && (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Hero Readiness & Completion Strip */}
      {!loading && (
        <GlassCard accent className="mb-7 p-6">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="flex items-center gap-5">
              <CompletionRing percentage={completionPct} />
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant={readyExam ? "live" : "info"}>
                    {readyExam ? "Action Available" : "Up to Date"}
                  </Badge>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {completedAttempts.length} of {exams.length} assigned exams completed
                  </span>
                </div>
                <h2 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                  {readyExam
                    ? `${readyExam.title} is ready for your session`
                    : "All assigned evaluations are accounted for"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Ensure good lighting, physical webcam access, and a quiet room before entering
                  any proctored test room.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <Link to="/results">
                <Button variant="secondary" size="sm">
                  View Scorecards
                </Button>
              </Link>
              <Link to="/violations">
                <Button variant="ghost" size="sm">
                  Integrity Log
                </Button>
              </Link>
            </div>
          </div>
        </GlassCard>
      )}

      {/* KPI Metrics */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Assigned Exams"
          value={loading ? "—" : exams.length}
          icon={BookOpen}
          accentColor="indigo"
          trend="Active curriculum"
        />
        <StatCard
          label="Completed"
          value={loading ? "—" : completedAttempts.length}
          icon={CheckCircle2}
          accentColor="emerald"
          trend="Graded & locked"
        />
        <StatCard
          label="Average Score"
          value={loading ? "—" : `${avgScore}%`}
          icon={Award}
          accentColor="sky"
          trend={
            completedAttempts.length
              ? `Across ${completedAttempts.length} attempt(s)`
              : "No attempts yet"
          }
        />
        <StatCard
          label="Ready to Start"
          value={
            loading
              ? "—"
              : enrichedExams.filter(
                  (e) =>
                    e.scheduleStatus === "ready" ||
                    e.scheduleStatus === "in_progress"
                ).length
          }
          icon={Clock}
          accentColor="amber"
          trend="Within open schedule"
        />
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-7 xl:grid-cols-12">
        {/* Assigned Exams */}
        <section className="xl:col-span-8">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Assigned Examinations
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assessments..."
                className="h-9 w-full rounded-xl border border-slate-200/90 bg-white pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Filter Pills */}
          <div className="mb-5 flex flex-wrap gap-2">
            {[
              { id: "all", label: "All" },
              { id: "ready", label: "Ready / Active" },
              { id: "upcoming", label: "Upcoming" },
              { id: "completed", label: "Completed" },
              { id: "expired", label: "Closed" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filter === tab.id
                    ? "bg-indigo-600 text-white shadow-xs dark:bg-indigo-500"
                    : "bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : filteredExams.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No matching examinations"
              description={
                exams.length === 0
                  ? "You have no assigned exams yet. Check back once your proctor or administrator schedules one."
                  : "Try adjusting your search term or status filter."
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredExams.map((exam) => {
                const st = exam.scheduleStatus;
                const badgeMap = {
                  in_progress: { variant: "warning", label: "In Progress" },
                  ready: { variant: "live", label: "Ready" },
                  upcoming: { variant: "info", label: "Upcoming" },
                  completed: { variant: "success", label: "Completed" },
                  expired: { variant: "neutral", label: "Window Closed" },
                };
                const badge = badgeMap[st] || badgeMap.ready;
                const canEnter = st === "ready" || st === "in_progress";

                return (
                  <GlassCard key={exam._id} hover className="flex flex-col p-5">
                    <div className="flex items-start justify-between gap-2">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {exam.duration} min
                      </span>
                    </div>

                    <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                      {exam.title}
                    </h3>
                    {(exam.instructions || exam.description) && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {exam.instructions || exam.description}
                      </p>
                    )}

                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200/70 bg-slate-50/70 p-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/60">
                      <div>
                        <span className="text-slate-400">Questions</span>
                        <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {exam.questionCount ?? exam.questions?.length ?? 0}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Max Violations</span>
                        <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          T = {exam.maxViolations ?? 3}
                        </p>
                      </div>
                    </div>

                    {(exam.startTime || exam.endTime) && (
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {exam.startTime
                            ? `From ${new Date(exam.startTime).toLocaleString()}`
                            : ""}
                          {exam.endTime
                            ? ` • Until ${new Date(exam.endTime).toLocaleString()}`
                            : ""}
                        </span>
                      </div>
                    )}

                    <div className="mt-5 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-2">
                      {st === "completed" ? (
                        <>
                          <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            Score: {exam.attempt?.score ?? 0}/{exam.attempt?.maxScore ?? 0}
                          </span>
                          <Link to="/results">
                            <Button variant="secondary" size="sm">
                              View Result
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </>
                      ) : canEnter ? (
                        <Button
                          variant="primary"
                          size="sm"
                          className="w-full"
                          onClick={() => navigate(`/exam/${exam._id}`)}
                        >
                          {st === "in_progress" ? "Resume Attempt" : "Enter Exam Room"}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <Button variant="secondary" size="sm" className="w-full" disabled>
                          {st === "upcoming" ? "Not Open Yet" : "Schedule Closed"}
                        </Button>
                      )}
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Submissions & Integrity Sidebar */}
        <aside className="space-y-6 xl:col-span-4">
          <GlassCard className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Recent Submissions
              </h2>
              <Link
                to="/results"
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                All results
              </Link>
            </div>

            {completedAttempts.length === 0 ? (
              <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Completed exam attempts and graded scorecards will appear here once submitted.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {completedAttempts.slice(0, 4).map((att) => {
                  const pct = att.maxScore
                    ? Math.round(((Number(att.score) || 0) / att.maxScore) * 100)
                    : 0;
                  return (
                    <div
                      key={att._id}
                      className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          {att.examId?.title || "Assessment"}
                        </p>
                        <Badge
                          variant={
                            att.status === "auto_submitted" ? "danger" : "success"
                          }
                        >
                          {att.status === "auto_submitted" ? "Auto-Locked" : "Submitted"}
                        </Badge>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {att.score ?? 0} / {att.maxScore ?? 0} ({pct}%)
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ShieldAlert className="h-3 w-3 text-amber-500" />
                          {att.violationCount ?? 0} flags
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassCard>

          <GlassCard className="p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Proctoring Readiness
              </h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <li>• Keep your face centered inside the webcam frame.</li>
              <li>• Do not switch tabs, minimize fullscreen, or copy text.</li>
              <li>• Answers autosave to the server immediately on change.</li>
              <li>• Reaching threshold T automatically submits your test.</li>
            </ul>
          </GlassCard>
        </aside>
      </div>
    </AppLayout>
  );
}
