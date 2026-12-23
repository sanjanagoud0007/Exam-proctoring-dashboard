import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Award,
  BookOpen,
  Database,
  FilePlus2,
  ShieldAlert,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import API from "../services/api";
import createSocket from "../services/socket";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import ConfirmModal from "../components/ConfirmModal";
import { SkeletonCard } from "../components/ui/Skeleton";

const PIE_COLORS = ["#10b981", "#f43f5e"];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-elevated dark:border-slate-700 dark:bg-slate-900">
      {label && <p className="font-bold text-slate-900 dark:text-white">{label}</p>}
      <p className="mt-0.5 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
        {payload[0].name}: {payload[0].value}
      </p>
    </div>
  );
}

export default function AdminDashboard() {
  const { toast } = useToast();

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [liveEvents, setLiveEvents] = useState([]);
  const [seedModalOpen, setSeedModalOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const fetchAnalytics = useCallback(async () => {
    try {
      const { data } = await API.get("/analytics/admin");
      setAnalytics(data);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load platform analytics.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    const socket = createSocket();
    socket.on("connect", () => socket.emit("joinProctorRoom"));
    if (socket.connected) socket.emit("joinProctorRoom");

    socket.on("proctorEvent", (ev) => {
      if (!ev) return;
      setLiveEvents((prev) => [ev, ...prev].slice(0, 15));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleSeedDemo = async () => {
    setSeedModalOpen(false);
    setSeeding(true);
    try {
      const { data } = await API.post("/seed");
      toast.success(data?.message || "Demo dataset populated successfully.");
      fetchAnalytics();
    } catch (err) {
      toast.error(err.response?.data?.message || "Demo seed failed.");
    } finally {
      setSeeding(false);
    }
  };

  const violationBars = useMemo(() => {
    const raw = analytics?.violationHeatmap || [];
    return raw.map((item) => ({
      type: item._id || "OTHER",
      count: item.count || 0,
    }));
  }, [analytics]);

  const passFailData = useMemo(() => {
    const pass = analytics?.passFailRatio?.pass || 0;
    const fail = analytics?.passFailRatio?.fail || 0;
    return [
      { name: "Passed", value: pass },
      { name: "Below 40%", value: fail },
    ];
  }, [analytics]);

  const passPct = useMemo(() => {
    const pass = analytics?.passFailRatio?.pass || 0;
    const fail = analytics?.passFailRatio?.fail || 0;
    const total = pass + fail;
    return total > 0 ? Math.round((pass / total) * 100) : 0;
  }, [analytics]);

  return (
    <AppLayout title="Admin Control Center">
      <PageHeader
        title="Platform Control Center"
        subtitle="System-wide telemetry, pass-rate analytics, violation breakdown, and administrative actions."
        badge={<Badge variant="info">Administrator</Badge>}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={seeding}
              onClick={() => setSeedModalOpen(true)}
              icon={Database}
            >
              {seeding ? "Seeding..." : "Seed Demo Data"}
            </Button>
            <Link to="/admin/exams/create">
              <Button variant="primary" size="sm" icon={FilePlus2}>
                Create Exam
              </Button>
            </Link>
          </div>
        }
      />

      {/* Primary KPIs */}
      <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Students"
          value={loading ? "—" : analytics?.totalStudents ?? 0}
          icon={Users}
          accentColor="indigo"
          trend={`${analytics?.totalProctors ?? 0} proctor account(s)`}
        />
        <StatCard
          label="Examinations"
          value={loading ? "—" : analytics?.totalExams ?? 0}
          icon={BookOpen}
          accentColor="sky"
          trend={`${analytics?.examsConducted ?? 0} total attempt(s)`}
        />
        <StatCard
          label="Active Sessions"
          value={loading ? "—" : analytics?.activeSessions ?? 0}
          icon={Activity}
          accentColor="emerald"
          trend={`Avg score ${analytics?.averageScore ?? 0}`}
        />
        <StatCard
          label="Violations Logged"
          value={loading ? "—" : analytics?.totalViolations ?? 0}
          icon={ShieldAlert}
          accentColor="rose"
          trend={`Avg ${analytics?.averageViolations ?? 0} / attempt`}
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="mb-7 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <GlassCard className="p-6 lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Violation Event Breakdown
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Frequency by proctoring signal type across all attempts
                  </p>
                </div>
                <Link
                  to="/violations"
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Inspect logs
                </Link>
              </div>

              {violationBars.length === 0 ? (
                <div className="flex h-64 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                  No violation events recorded yet.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={violationBars}
                      margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="rgba(148,163,184,0.2)"
                      />
                      <XAxis
                        dataKey="type"
                        tick={{ fontSize: 10, fill: "#94a3b8" }}
                        interval={0}
                        angle={-18}
                        textAnchor="end"
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#94a3b8" }}
                      />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar
                        dataKey="count"
                        name="Events"
                        fill="#4f46e5"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </GlassCard>

            <GlassCard className="p-6 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Completion Pass Rate
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    40% passing threshold across submitted attempts
                  </p>
                </div>
                <Award className="h-4 w-4 text-emerald-500" />
              </div>

              <div className="relative h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={passFailData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={80}
                      paddingAngle={4}
                    >
                      {passFailData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={PIE_COLORS[idx % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                    {passPct}%
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Pass rate
                  </span>
                </div>
              </div>

              <div className="mt-2 flex items-center justify-center gap-6 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Passed: {analytics?.passFailRatio?.pass ?? 0}
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  Below 40%: {analytics?.passFailRatio?.fail ?? 0}
                </span>
              </div>
            </GlassCard>
          </div>

          {/* Operational Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Recent Attempts Table */}
            <GlassCard className="overflow-hidden lg:col-span-8">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800/80">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Recent Submitted Attempts
                </h2>
                <Link
                  to="/results"
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Open full reports
                </Link>
              </div>

              {!analytics?.recentAttempts?.length ? (
                <p className="p-6 text-xs text-slate-500 dark:text-slate-400">
                  No submitted examination attempts recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                      <tr>
                        <th className="px-5 py-3">Candidate</th>
                        <th className="px-5 py-3">Exam</th>
                        <th className="px-5 py-3">Score</th>
                        <th className="px-5 py-3">Flags</th>
                        <th className="px-5 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {analytics.recentAttempts.slice(0, 8).map((att) => (
                        <tr
                          key={att._id}
                          className="transition hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
                        >
                          <td className="px-5 py-3 font-semibold text-slate-900 dark:text-white">
                            {att.studentId?.name || "Student"}
                          </td>
                          <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                            {att.examId?.title || "Assessment"}
                          </td>
                          <td className="px-5 py-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {att.score ?? 0}/{att.maxScore ?? 0}
                          </td>
                          <td className="px-5 py-3 font-mono text-slate-600 dark:text-slate-400">
                            {att.violationCount ?? 0}
                          </td>
                          <td className="px-5 py-3">
                            <Badge
                              variant={
                                att.status === "auto_submitted"
                                  ? "danger"
                                  : "success"
                              }
                            >
                              {att.status === "auto_submitted"
                                ? "Auto-Locked"
                                : "Submitted"}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </GlassCard>

            {/* Live Security Stream */}
            <GlassCard className="p-5 lg:col-span-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Live Security Feed
                </h2>
                <Badge variant="live">Real-time</Badge>
              </div>
              {liveEvents.length === 0 ? (
                <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Real-time Socket.IO violation alerts from active exam rooms appear here immediately.
                </p>
              ) : (
                <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {liveEvents.map((ev, idx) => (
                    <div
                      key={`${ev.timestamp}-${idx}`}
                      className="rounded-xl border border-slate-200/80 p-3 text-xs dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {ev.studentName || "Student"}
                        </span>
                        <Badge variant={ev.autoSubmitted ? "danger" : "warning"}>
                          {ev.type}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {ev.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>
          </div>
        </>
      )}

      <ConfirmModal
        open={seedModalOpen}
        title="Populate Demo Dataset?"
        message="This inserts sample student/proctor users, an exam, and demo analytics records if they do not already exist."
        confirmLabel="Run Seed"
        onConfirm={handleSeedDemo}
        onCancel={() => setSeedModalOpen(false)}
      />
    </AppLayout>
  );
}
