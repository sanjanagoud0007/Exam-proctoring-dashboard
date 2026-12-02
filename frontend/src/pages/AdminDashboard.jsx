import { useEffect, useState } from "react";
import { createSocket } from "../services/socket";
import { useNavigate } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { FiUsers, FiFileText, FiAlertTriangle, FiPlus, FiActivity } from "react-icons/fi";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import ConfirmModal from "../components/ConfirmModal";
import { SkeletonCard } from "../components/ui/Skeleton";

const COLORS = ["#4f46e5", "#94a3b8"];

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [events, setEvents] = useState([]);
  const [seeding, setSeeding] = useState(false);
  const [confirmSeedOpen, setConfirmSeedOpen] = useState(false);

  useEffect(() => {
    const socket = createSocket();
    socket.on("connect", () => socket.emit("joinProctorRoom"));
    socket.on("proctorEvent", (d) =>
      setEvents((p) => [d, ...p].slice(0, 20))
    );

    let active = true;
    API.get("/analytics/admin")
      .then(({ data }) => {
        if (active) setAnalytics(data);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, "Failed to load platform analytics"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);

  const runSeed = async () => {
    setConfirmSeedOpen(false);
    setSeeding(true);
    try {
      const { data } = await API.post("/seed");
      toast(data.message || "Demo database seeded", "success");
      const { data: stats } = await API.get("/analytics/admin");
      setAnalytics(stats);
      setError("");
    } catch (err) {
      toast(getApiErrorMessage(err, "Seed failed"), "error");
    }
    setSeeding(false);
  };

  const heatmap =
    analytics?.violationHeatmap?.map((v) => ({
      name: v._id,
      count: v.count,
    })) || [];

  const passCount = analytics?.passFailRatio?.pass || 0;
  const failCount = analytics?.passFailRatio?.fail || 0;

  return (
    <AppLayout title="Admin Overview">
      <PageHeader
        title="Platform overview"
        subtitle="System-wide users, assessments, pass rates, and live integrity alerts"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={seeding}
              onClick={() => setConfirmSeedOpen(true)}
            >
              {seeding ? "Seeding…" : "Seed demo data"}
            </Button>
            <Button icon={FiPlus} onClick={() => navigate("/admin/exams/create")}>
              Create exam
            </Button>
          </div>
        }
      />

      <ConfirmModal
        open={confirmSeedOpen}
        title="Reset and seed demo database?"
        confirmLabel="Seed demo data"
        confirmVariant="danger"
        message="This will clear existing attempts, violation logs, active sessions, drafts, and demo accounts (requires ALLOW_SEED=true in development)."
        onCancel={() => setConfirmSeedOpen(false)}
        onConfirm={runSeed}
      />

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <GlassCard className="p-6 text-sm text-red-600 dark:text-red-400">
          {error}
        </GlassCard>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
            <StatCard
              label="Students"
              value={analytics?.totalStudents ?? 0}
              trend={`${analytics?.totalProctors ?? 0} proctor(s)`}
              icon={FiUsers}
            />
            <StatCard
              label="Exams"
              value={analytics?.totalExams ?? 0}
              trend={`${analytics?.examsConducted ?? 0} total attempts`}
              icon={FiFileText}
            />
            <StatCard
              label="Violations"
              value={analytics?.totalViolations ?? 0}
              trend={`Avg ${analytics?.averageViolations ?? 0} / attempt`}
              icon={FiAlertTriangle}
            />
            <StatCard
              label="Average score"
              value={analytics?.averageScore ?? 0}
              trend={`${analytics?.activeSessions ?? 0} live session(s)`}
              icon={FiActivity}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-6 mb-6">
            <GlassCard className="h-80 flex flex-col">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                Violations by event type
              </h2>
              {heatmap.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                  No violation events logged yet.
                </div>
              ) : (
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={heatmap}>
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#64748b" />
                      <YAxis allowDecimals={false} stroke="#64748b" />
                      <Tooltip />
                      <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </GlassCard>

            <GlassCard className="h-80 flex flex-col">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                Overall pass / fail distribution
              </h2>
              {passCount + failCount === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                  No completed attempts available yet.
                </div>
              ) : (
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={[
                          { name: "Pass (≥40%)", value: passCount },
                          { name: "Fail (<40%)", value: failCount },
                        ]}
                        dataKey="value"
                        innerRadius={52}
                        outerRadius={82}
                        label
                      >
                        {COLORS.map((c, i) => (
                          <Cell key={i} fill={c} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </GlassCard>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <GlassCard>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Recent completed attempts
              </h2>
              {(analytics?.recentAttempts || []).length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No completed attempts yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-60 overflow-y-auto">
                  {analytics.recentAttempts.map((a) => (
                    <div
                      key={a._id}
                      className="py-2.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {a.studentId?.name || "Student"}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {a.examId?.title || "Exam"}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-semibold tabular-nums">
                          {a.score}
                          {a.maxScore ? `/${a.maxScore}` : ""}
                        </span>
                        <p className="text-[11px] text-slate-500">{a.riskLevel}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>

            <GlassCard>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Live violation stream
                </h2>
                <Badge variant="live">Live</Badge>
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {events.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    No live alerts received during this session.
                  </p>
                ) : (
                  events.map((ev, i) => (
                    <div key={i} className="py-2.5 flex items-start justify-between gap-2">
                      <div>
                        <span className="font-medium text-indigo-600 dark:text-indigo-400">
                          {ev.type}
                        </span>{" "}
                        <span className="text-slate-600 dark:text-slate-300">
                          — {ev.message}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 shrink-0">
                        {ev.studentName}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </GlassCard>
          </div>
        </>
      )}
    </AppLayout>
  );
};

export default AdminDashboard;
