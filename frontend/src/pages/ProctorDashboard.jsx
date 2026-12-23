import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Camera,
  Eye,
  FilePlus2,
  MessageSquare,
  Send,
  ShieldAlert,
  ShieldX,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import API from "../services/api";
import createSocket from "../services/socket";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import StudentMultiSelect from "../components/StudentMultiSelect";
import ExamChat from "../components/ExamChat";
import ConfirmModal from "../components/ConfirmModal";
import { SkeletonCard } from "../components/ui/Skeleton";

export default function ProctorDashboard() {
  const { user } = useContext(AuthContext);
  const { toast } = useToast();

  const [students, setStudents] = useState([]);
  const [exams, setExams] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [frames, setFrames] = useState({});
  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState({
    activeStudents: 0,
    examsRunning: 0,
    warnings: 0,
    suspiciousActivities: 0,
  });

  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState(null);
  const [feedFilter, setFeedFilter] = useState("all"); // all | flagged

  // Assign & Chat states
  const [assignExamId, setAssignExamId] = useState("");
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [assigning, setAssigning] = useState(false);
  const [chatExamId, setChatExamId] = useState("");

  // Intervention states
  const [warnTarget, setWarnTarget] = useState(null);
  const [warnMessage, setWarnMessage] = useState("");
  const [terminateTarget, setTerminateTarget] = useState(null);
  const [intervening, setIntervening] = useState(false);

  const loadInitialData = useCallback(async () => {
    try {
      const [studRes, examRes, sessRes] = await Promise.all([
        API.get("/users/students"),
        API.get("/exams"),
        API.get("/sessions/active"),
      ]);
      const studList = Array.isArray(studRes.data) ? studRes.data : [];
      const examList = Array.isArray(examRes.data) ? examRes.data : [];
      const sessList = Array.isArray(sessRes.data) ? sessRes.data : [];

      setStudents(studList);
      setExams(examList);
      setSessions(sessList);
      if (examList.length > 0) {
        setAssignExamId((prev) => prev || examList[0]._id);
        setChatExamId((prev) => prev || examList[0]._id);
      }
      setStats((prev) => ({
        ...prev,
        activeStudents: sessList.length,
        examsRunning: new Set(
          sessList.map((s) => s.examId?._id || s.examId).filter(Boolean)
        ).size,
      }));
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load command console.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    const s = createSocket();
    setSocket(s);

    const join = () => {
      s.emit("joinProctorRoom");
      s.emit("requestDashboardStats");
    };

    if (s.connected) join();
    s.on("connect", join);

    s.on("dashboardStats", (data) => {
      if (!data) return;
      setStats({
        activeStudents: data.activeStudents ?? 0,
        examsRunning: data.examsRunning ?? 0,
        warnings: data.warnings ?? 0,
        suspiciousActivities: data.suspiciousActivities ?? 0,
      });
      if (Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    });

    s.on("webcamFrame", (payload) => {
      if (!payload?.studentId || !payload?.frame) return;
      setFrames((prev) => ({
        ...prev,
        [String(payload.studentId)]: {
          frame: payload.frame,
          timestamp: payload.timestamp || Date.now(),
        },
      }));
    });

    s.on("proctorEvent", (ev) => {
      if (!ev) return;
      setEvents((prev) => [ev, ...prev].slice(0, 30));
      setSessions((prev) =>
        prev.map((sess) => {
          const sid = String(sess.studentId?._id || sess.studentId);
          const eid = String(sess.examId?._id || sess.examId);
          if (sid === String(ev.studentId) && eid === String(ev.examId)) {
            return {
              ...sess,
              violationCount: ev.count ?? (sess.violationCount || 0) + 1,
              cheatingScore: ev.cheatingScore ?? sess.cheatingScore,
            };
          }
          return sess;
        })
      );
    });

    s.on("sessionStarted", () => {
      s.emit("requestDashboardStats");
    });

    s.on("sessionEnded", (ev) => {
      if (ev?.studentId) {
        setSessions((prev) =>
          prev.filter(
            (sess) =>
              !(
                String(sess.studentId?._id || sess.studentId) ===
                  String(ev.studentId) &&
                String(sess.examId?._id || sess.examId) === String(ev.examId)
              )
          )
        );
      }
      s.emit("requestDashboardStats");
    });

    return () => {
      s.disconnect();
    };
  }, []);

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignExamId || selectedStudents.length === 0) {
      toast.warning("Select an exam and at least one student.");
      return;
    }
    setAssigning(true);
    try {
      await API.post("/exams/assign", {
        examId: assignExamId,
        studentIds: selectedStudents,
      });
      toast.success(`Assigned exam to ${selectedStudents.length} student(s).`);
      setSelectedStudents([]);
    } catch (err) {
      toast.error(err.response?.data?.message || "Assignment failed.");
    } finally {
      setAssigning(false);
    }
  };

  const handleIntervene = async ({ session, action, message }) => {
    const studentId = session.studentId?._id || session.studentId;
    const examId = session.examId?._id || session.examId;
    setIntervening(true);
    try {
      await API.post("/proctor/intervene", {
        studentId,
        examId,
        action,
        message,
      });
      toast.success(
        action === "terminate"
          ? "Exam session terminated and submitted."
          : "Official notice delivered to candidate."
      );
      if (action === "terminate") {
        setSessions((prev) =>
          prev.filter(
            (s) =>
              !(
                String(s.studentId?._id || s.studentId) === String(studentId) &&
                String(s.examId?._id || s.examId) === String(examId)
              )
          )
        );
      }
      setWarnTarget(null);
      setWarnMessage("");
      setTerminateTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.message || "Intervention request failed.");
    } finally {
      setIntervening(false);
    }
  };

  const visibleSessions = useMemo(() => {
    if (feedFilter === "flagged") {
      return sessions.filter((s) => (s.violationCount || s.warnings || 0) > 0);
    }
    return sessions;
  }, [sessions, feedFilter]);

  return (
    <AppLayout title="Proctor Command">
      <PageHeader
        title="Live Proctor Command"
        subtitle="Observe active examination feeds, triage violation alerts, and intervene in real time."
        badge={<Badge variant="live">Socket Connected</Badge>}
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/proctor/recordings">
              <Button variant="secondary" size="sm" icon={Video}>
                Recordings
              </Button>
            </Link>
            <Link to="/proctor/exams/create">
              <Button variant="primary" size="sm" icon={FilePlus2}>
                New Exam
              </Button>
            </Link>
          </div>
        }
      />

      {/* Live Telemetry KPIs */}
      <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Active Students"
          value={stats.activeStudents}
          icon={Users}
          accentColor="emerald"
          trend="In live sessions"
        />
        <StatCard
          label="Owned Exams"
          value={exams.length}
          icon={Eye}
          accentColor="indigo"
          trend={`${stats.examsRunning} currently running`}
        />
        <StatCard
          label="Active Warnings"
          value={stats.warnings}
          icon={AlertTriangle}
          accentColor="amber"
          trend="Across live attempts"
        />
        <StatCard
          label="Risk Score Sum"
          value={stats.suspiciousActivities}
          icon={Activity}
          accentColor="rose"
          trend="Weighted telemetry index"
        />
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Live Candidate Monitoring Wall */}
        <section className="space-y-4 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Live Candidate Feeds ({visibleSessions.length})
            </h2>
            <div className="flex gap-2">
              {[
                { id: "all", label: "All Active" },
                { id: "flagged", label: "Flagged Only" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFeedFilter(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    feedFilter === t.id
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : visibleSessions.length === 0 ? (
            <EmptyState
              icon={Camera}
              title="No active candidates right now"
              description={
                feedFilter === "flagged"
                  ? "No active sessions have triggered violations yet."
                  : "Live webcam snapshots and violation meters appear here automatically whenever a student enters one of your exams."
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {visibleSessions.map((sess) => {
                const sid = String(sess.studentId?._id || sess.studentId);
                const studentName = sess.studentId?.name || "Student";
                const examTitle = sess.examId?.title || "Examination";
                const vCount = sess.violationCount ?? sess.warnings ?? 0;
                const vMax = sess.maxViolations ?? sess.examId?.maxViolations ?? 3;
                const pct = Math.min(100, Math.round((vCount / Math.max(1, vMax)) * 100));
                const liveFrame = frames[sid]?.frame;

                return (
                  <GlassCard key={`${sid}-${sess._id || examTitle}`} className="overflow-hidden">
                    {/* Frame Preview */}
                    <div className="relative aspect-video bg-slate-950 flex items-center justify-center">
                      {liveFrame ? (
                        <img
                          src={liveFrame}
                          alt={`${studentName} webcam`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="text-center px-4">
                          <Camera className="mx-auto h-7 w-7 text-slate-600" />
                          <p className="mt-1.5 text-[11px] text-slate-500">
                            Awaiting next snapshot frame...
                          </p>
                        </div>
                      )}

                      <div className="absolute left-3 top-3 flex items-center gap-2">
                        <Badge variant="live">Live</Badge>
                      </div>
                      <div className="absolute right-3 top-3">
                        <Badge variant={vCount > 0 ? "danger" : "success"}>
                          {vCount} / {vMax} flags
                        </Badge>
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                            {studentName}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {examTitle}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Risk {sess.cheatingScore ?? 0}
                        </span>
                      </div>

                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            pct >= 75
                              ? "bg-rose-500"
                              : pct > 0
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          }`}
                          style={{ width: `${Math.max(8, pct)}%` }}
                        />
                      </div>

                      <div className="mt-4 flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="flex-1"
                          icon={ShieldAlert}
                          onClick={() => {
                            setWarnTarget(sess);
                            setWarnMessage("");
                          }}
                        >
                          Send Warning
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          className="flex-1"
                          icon={ShieldX}
                          onClick={() => setTerminateTarget(sess)}
                        >
                          End Session
                        </Button>
                      </div>
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          )}

          {/* Inline Warning Composer */}
          {warnTarget && (
            <GlassCard accent className="p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Send Official Proctor Notice to{" "}
                  {warnTarget.studentId?.name || "Candidate"}
                </h3>
                <button
                  type="button"
                  onClick={() => setWarnTarget(null)}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-600"
                >
                  Cancel
                </button>
              </div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={warnMessage}
                  onChange={(e) => setWarnMessage(e.target.value)}
                  placeholder="Enter warning message (e.g. Keep your face centered on camera)..."
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <Button
                  variant="primary"
                  size="md"
                  disabled={intervening}
                  icon={Send}
                  onClick={() =>
                    handleIntervene({
                      session: warnTarget,
                      action: "warn",
                      message: warnMessage,
                    })
                  }
                >
                  Dispatch Notice
                </Button>
              </div>
            </GlassCard>
          )}
        </section>

        {/* Right Operations Column */}
        <aside className="space-y-6 xl:col-span-4">
          {/* Live Violation Feed */}
          <GlassCard className="p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Real-Time Alert Feed
              </h3>
              <Link
                to="/violations"
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Full audit
              </Link>
            </div>

            {events.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                Listening for incoming browser and AI proctoring telemetry events...
              </p>
            ) : (
              <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {events.map((ev, idx) => (
                  <div
                    key={`${ev.timestamp}-${idx}`}
                    className="rounded-xl border border-slate-200/80 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {ev.studentName || "Candidate"}
                      </span>
                      <Badge variant={ev.autoSubmitted ? "danger" : "warning"}>
                        {ev.type}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                      {ev.message}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
                      <span>Count: {ev.count}/{ev.threshold}</span>
                      <span>
                        {ev.timestamp
                          ? new Date(ev.timestamp).toLocaleTimeString()
                          : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>

          {/* Assign Students */}
          <GlassCard className="p-5">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-indigo-500" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Assign Exam Cohort
              </h3>
            </div>

            <form onSubmit={handleAssignSubmit} className="mt-4 space-y-3">
              <select
                value={assignExamId}
                onChange={(e) => setAssignExamId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {exams.length === 0 && <option value="">No exams created</option>}
                {exams.map((ex) => (
                  <option key={ex._id} value={ex._id}>
                    {ex.title}
                  </option>
                ))}
              </select>

              <StudentMultiSelect
                students={students}
                selectedIds={selectedStudents}
                onChange={setSelectedStudents}
              />

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={assigning || exams.length === 0}
                className="w-full"
              >
                {assigning ? "Assigning..." : "Assign Selected Students"}
              </Button>
            </form>
          </GlassCard>

          {/* Exam Support Chat */}
          <GlassCard className="p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-indigo-500" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Support Chat
                </h3>
              </div>
              <select
                value={chatExamId}
                onChange={(e) => setChatExamId(e.target.value)}
                className="h-8 max-w-[160px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {exams.map((ex) => (
                  <option key={ex._id} value={ex._id}>
                    {ex.title}
                  </option>
                ))}
              </select>
            </div>
            {chatExamId ? (
              <ExamChat examId={chatExamId} socket={socket} user={user} />
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create an exam to open support chat.
              </p>
            )}
          </GlassCard>
        </aside>
      </div>

      <ConfirmModal
        open={Boolean(terminateTarget)}
        title="Terminate Candidate Session?"
        message={`This will immediately lock and grade ${
          terminateTarget?.studentId?.name || "the candidate"
        }'s current examination attempt on the server.`}
        confirmLabel="Terminate & Submit"
        confirmVariant="danger"
        onConfirm={() =>
          handleIntervene({
            session: terminateTarget,
            action: "terminate",
            message: "Terminated by proctor due to examination rule violation.",
          })
        }
        onCancel={() => setTerminateTarget(null)}
      />
    </AppLayout>
  );
}
