import { useEffect, useState, useContext } from "react";
import { createSocket } from "../services/socket";
import { useNavigate } from "react-router-dom";
import {
  FiUsers,
  FiAlertTriangle,
  FiVideo,
  FiActivity,
  FiPlus,
  FiMessageSquare,
  FiSlash,
} from "react-icons/fi";
import { getApiErrorMessage } from "../utils/apiError";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import ConfirmModal from "../components/ConfirmModal";
import StudentMultiSelect from "../components/StudentMultiSelect";
import ExamChat from "../components/ExamChat";

const ProctorDashboard = () => {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [events, setEvents] = useState([]);
  const [students, setStudents] = useState([]);
  const [exams, setExams] = useState([]);
  const [selectedExam, setSelectedExam] = useState("");
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [chatExamId, setChatExamId] = useState("");
  const [socket, setSocket] = useState(null);
  const [activeSessions, setActiveSessions] = useState([]);
  const [stats, setStats] = useState({
    activeStudents: 0,
    warnings: 0,
    examsRunning: 0,
    suspiciousActivities: 0,
  });
  const [liveFrames, setLiveFrames] = useState({});

  // Intervention states
  const [noticeTarget, setNoticeTarget] = useState(null);
  const [noticeText, setNoticeText] = useState("");
  const [terminateTarget, setTerminateTarget] = useState(null);
  const [intervening, setIntervening] = useState(false);

  useEffect(() => {
    const socketInstance = createSocket();
    setSocket(socketInstance);

    const requestStats = () => {
      socketInstance.emit("joinProctorRoom");
      socketInstance.emit("requestDashboardStats");
    };

    socketInstance.on("connect", requestStats);

    socketInstance.on("proctorEvent", (data) => {
      setEvents((prev) => [data, ...prev].slice(0, 50));
      setStats((s) => ({
        ...s,
        warnings: s.warnings + 1,
        suspiciousActivities: s.suspiciousActivities + (data.score || 1),
      }));
      setActiveSessions((prev) =>
        prev.map((sess) => {
          const sId = sess.studentId?._id || sess.studentId;
          const eId = sess.examId?._id || sess.examId;
          if (
            String(sId) === String(data.studentId) &&
            String(eId) === String(data.examId)
          ) {
            return {
              ...sess,
              violationCount: data.count ?? sess.violationCount ?? 0,
              maxViolations: data.threshold ?? sess.maxViolations ?? 3,
              cheatingScore: data.cheatingScore ?? sess.cheatingScore,
            };
          }
          return sess;
        })
      );
    });

    socketInstance.on("dashboardStats", (data) => {
      setStats(data);
      if (Array.isArray(data.sessions)) {
        setActiveSessions(data.sessions);
      }
    });

    socketInstance.on("sessionStarted", (data) => {
      setActiveSessions((prev) => {
        const exists = prev.some((sess) => {
          const sId = sess.studentId?._id || sess.studentId;
          const eId = sess.examId?._id || sess.examId;
          return (
            String(sId) === String(data.studentId) &&
            String(eId) === String(data.examId)
          );
        });
        if (exists) return prev;
        return [
          {
            _id: `${data.studentId}-${data.examId}`,
            studentId: { _id: data.studentId, name: data.studentName },
            examId: { _id: data.examId, maxViolations: data.maxViolations ?? 3 },
            violationCount: 0,
            maxViolations: data.maxViolations ?? 3,
          },
          ...prev,
        ];
      });
      socketInstance.emit("requestDashboardStats");
    });

    socketInstance.on("sessionEnded", (data) => {
      setActiveSessions((prev) =>
        prev.filter((sess) => {
          const sId = sess.studentId?._id || sess.studentId;
          const eId = sess.examId?._id || sess.examId;
          return !(
            String(sId) === String(data.studentId) &&
            String(eId) === String(data.examId)
          );
        })
      );
      setLiveFrames((prev) => {
        const next = { ...prev };
        delete next[data.studentId];
        return next;
      });
      socketInstance.emit("requestDashboardStats");
    });

    socketInstance.on("webcamFrame", (data) => {
      if (data.studentId && data.frame) {
        setLiveFrames((prev) => ({
          ...prev,
          [data.studentId]: data,
        }));
      }
    });

    Promise.all([
      API.get("/users/students"),
      API.get("/exams"),
      API.get("/sessions/active").catch(() => ({ data: [] })),
    ])
      .then(([s, e, sess]) => {
        setStudents(s.data);
        setExams(e.data);
        if (e.data?.length && !chatExamId) {
          setChatExamId(e.data[0]._id);
        }
        if (Array.isArray(sess.data) && sess.data.length) {
          setActiveSessions(sess.data);
        }
      })
      .catch((err) => {
        setError(getApiErrorMessage(err, "Failed to load proctor workspace"));
      })
      .finally(() => setLoading(false));

    return () => socketInstance.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExamChange = (examId) => {
    setSelectedExam(examId);
    if (examId) setChatExamId(examId);
    if (!examId) {
      setSelectedStudents([]);
      return;
    }
    const exam = exams.find((e) => e._id === examId);
    if (exam?.assignedStudents?.length) {
      setSelectedStudents(
        exam.assignedStudents.map((s) => String(s._id || s))
      );
    } else {
      setSelectedStudents([]);
    }
  };

  const assignExam = async () => {
    if (!selectedExam) {
      toast("Select an exam first", "error");
      return;
    }
    if (selectedStudents.length === 0) {
      toast("Select at least one student", "error");
      return;
    }
    try {
      const { data } = await API.post("/exams/assign", {
        examId: selectedExam,
        studentIds: selectedStudents,
      });
      toast(
        `Exam assigned to ${selectedStudents.length} student(s)`,
        "success"
      );
      if (data?.exam?.assignedStudents) {
        setSelectedStudents(
          data.exam.assignedStudents.map((id) => String(id))
        );
      }
    } catch (err) {
      toast(getApiErrorMessage(err, "Assign failed"), "error");
    }
  };

  const sendProctorNotice = async (e) => {
    e.preventDefault();
    if (!noticeTarget || !noticeText.trim() || intervening) return;
    setIntervening(true);
    try {
      await API.post("/proctor/intervene", {
        studentId: noticeTarget.studentId?._id || noticeTarget.studentId,
        examId: noticeTarget.examId?._id || noticeTarget.examId,
        action: "warn",
        message: noticeText.trim(),
      });
      toast(`Notice sent to ${noticeTarget.studentId?.name || "student"}`, "success");
      setNoticeTarget(null);
      setNoticeText("");
    } catch (err) {
      toast(getApiErrorMessage(err, "Could not send notice"), "error");
    }
    setIntervening(false);
  };

  const confirmTerminateAttempt = async () => {
    if (!terminateTarget || intervening) return;
    setIntervening(true);
    try {
      await API.post("/proctor/intervene", {
        studentId: terminateTarget.studentId?._id || terminateTarget.studentId,
        examId: terminateTarget.examId?._id || terminateTarget.examId,
        action: "terminate",
      });
      toast(`Attempt ended for ${terminateTarget.studentId?.name || "student"}`, "success");
    } catch (err) {
      toast(getApiErrorMessage(err, "Could not terminate attempt"), "error");
    }
    setIntervening(false);
    setTerminateTarget(null);
  };

  return (
    <AppLayout title="Live monitor">
      <PageHeader
        title={`Proctor workspace — ${user?.name || "Proctor"}`}
        subtitle="Monitor active sessions, intervene on suspicious activity, and support candidates"
        action={
          <div className="flex items-center gap-2.5">
            <Badge variant="live">Real-time connected</Badge>
            <Button icon={FiPlus} onClick={() => navigate("/proctor/exams/create")}>
              Create exam
            </Button>
          </div>
        }
      />

      {error && (
        <GlassCard className="mb-6 text-sm text-red-600 dark:text-red-400">
          {error}
        </GlassCard>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-6">
        <StatCard
          label="Active sessions"
          value={activeSessions.length || stats.activeStudents}
          icon={FiUsers}
        />
        <StatCard label="Managed exams" value={exams.length} icon={FiActivity} />
        <StatCard label="Warnings" value={stats.warnings} icon={FiAlertTriangle} />
        <StatCard
          label="Cumulative risk"
          value={stats.suspiciousActivities}
          icon={FiVideo}
        />
      </div>

      {/* Active candidates & intervention controls */}
      <GlassCard className="mb-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Active candidates
            </h2>
            <p className="text-xs text-slate-500">
              Live violation counts against exam thresholds with direct proctor intervention
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {activeSessions.length} active
          </span>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 py-4">Loading active sessions…</p>
        ) : activeSessions.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No candidates currently taking an exam.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeSessions.map((sess) => {
              const sId = sess.studentId?._id || sess.studentId;
              const sName = sess.studentId?.name || "Student";
              const eTitle = sess.examId?.title || "Exam";
              const count = sess.violationCount ?? sess.warnings ?? 0;
              const limit = sess.maxViolations ?? sess.examId?.maxViolations ?? 3;
              const pct = Math.min(100, Math.round((count / Math.max(limit, 1)) * 100));
              const frameData = liveFrames[sId];

              return (
                <div
                  key={sess._id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 space-y-3"
                >
                  {frameData?.frame && (
                    <img
                      src={frameData.frame}
                      alt={`${sName} webcam feed`}
                      className="h-32 w-full rounded-lg object-cover border border-slate-200 dark:border-slate-800"
                    />
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {sName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{eTitle}</p>
                    </div>
                    <Badge
                      variant={
                        count >= limit ? "danger" : count > 0 ? "warning" : "success"
                      }
                    >
                      {count} / {limit}
                    </Badge>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full transition-all ${
                        count >= limit
                          ? "bg-red-500"
                          : count > 0
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={FiMessageSquare}
                      className="flex-1"
                      onClick={() => {
                        setNoticeTarget(sess);
                        setNoticeText("");
                      }}
                    >
                      Warn
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      icon={FiSlash}
                      className="flex-1"
                      onClick={() => setTerminateTarget(sess)}
                    >
                      End
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {noticeTarget && (
          <form
            onSubmit={sendProctorNotice}
            className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-500/30 dark:bg-indigo-500/10"
          >
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
              Send direct warning to {noticeTarget.studentId?.name || "student"}
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                value={noticeText}
                onChange={(e) => setNoticeText(e.target.value)}
                placeholder="e.g. Keep your camera centered and stop looking off-screen."
                required
                className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <Button type="submit" size="sm" disabled={intervening}>
                Send notice
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setNoticeTarget(null)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </GlassCard>

      <div className="grid gap-6 lg:grid-cols-2 mb-6">
        <GlassCard>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Assign exam to students
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Select an exam you manage and assign eligible student accounts.
          </p>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Exam
          </label>
          <select
            value={selectedExam}
            onChange={(e) => handleExamChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 mb-4 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="">Select exam</option>
            {exams.map((e) => (
              <option key={e._id} value={e._id}>
                {e.title}
              </option>
            ))}
          </select>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
            Students
          </label>
          <StudentMultiSelect
            students={students}
            selectedIds={selectedStudents}
            onChange={setSelectedStudents}
            emptyMessage="No students found. Approve student accounts first."
          />
          <Button
            onClick={assignExam}
            className="mt-4"
            disabled={!selectedExam || selectedStudents.length === 0}
          >
            Assign to {selectedStudents.length || 0} student
            {selectedStudents.length === 1 ? "" : "s"}
          </Button>
        </GlassCard>

        <GlassCard>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Exam support chat
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Respond directly to candidate support questions in real time.
          </p>
          <select
            value={chatExamId}
            onChange={(e) => setChatExamId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 mb-4 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="">Select exam for chat</option>
            {exams.map((e) => (
              <option key={e._id} value={e._id}>
                {e.title}
              </option>
            ))}
          </select>
          {chatExamId ? (
            <ExamChat examId={chatExamId} socket={socket} user={user} />
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">
              Select an exam to open chat.
            </p>
          )}
        </GlassCard>
      </div>

      {/* Live violation feed */}
      <GlassCard>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <FiAlertTriangle className="text-amber-500" size={16} />
            Live violation stream
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {events.length} event(s)
          </span>
        </div>
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
          {events.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No live violation events received yet.
            </p>
          ) : (
            events.map((ev, i) => (
              <div
                key={`${ev.timestamp || i}-${i}`}
                className="py-3 flex flex-wrap items-start justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant={ev.autoSubmitted ? "danger" : "warning"}>
                      {ev.type}
                    </Badge>
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {ev.studentName}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {ev.message}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-500 tabular-nums">
                  {ev.count !== undefined && (
                    <p className="font-semibold text-amber-600 dark:text-amber-400">
                      {ev.count} / {ev.threshold ?? 3}
                      {ev.autoSubmitted ? " · AUTO-SUBMITTED" : ""}
                    </p>
                  )}
                  <p>{new Date(ev.timestamp).toLocaleTimeString()}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </GlassCard>

      <ConfirmModal
        open={Boolean(terminateTarget)}
        title={`End attempt for ${terminateTarget?.studentId?.name || "student"}?`}
        confirmLabel="Terminate & submit"
        message="This will immediately auto-submit and lock the student's active exam attempt with reason PROCTOR_TERMINATED."
        onCancel={() => setTerminateTarget(null)}
        onConfirm={confirmTerminateAttempt}
      />
    </AppLayout>
  );
};

export default ProctorDashboard;
