import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudCheck,
  Flag,
  Maximize2,
  MessageSquare,
  Mic,
  Monitor,
  Play,
  Send,
  ShieldAlert,
  ShieldCheck,
  Video,
} from "lucide-react";
import API from "../services/api";
import createSocket from "../services/socket";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useProctoring } from "../hooks/useProctoring";
import { setupBrowserLockdown } from "../utils/browserLockdown";
import { setupVoiceDetection } from "../utils/voiceDetection";
import { startScreenRecording } from "../utils/screenRecorder";
import { VIOLATION_TYPES } from "../utils/proctoring";
import Timer from "../components/Timer";
import WebcamMonitor from "../components/WebcamMonitor";
import ExamChat from "../components/ExamChat";
import WarningModal from "../components/WarningModal";
import LockScreen from "../components/LockScreen";
import ConfirmModal from "../components/ConfirmModal";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import BrandLogo from "../components/BrandLogo";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export default function ExamPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const { toast } = useToast();

  // Exam & attempt state
  const [exam, setExam] = useState(null);
  const [attemptId, setAttemptId] = useState(null);
  const [deadlineAt, setDeadlineAt] = useState(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [flagged, setFlagged] = useState(() => new Set());
  const [activeQuestion, setActiveQuestion] = useState(0);

  // Flow & telemetry state
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [starting, setStarting] = useState(false);
  const [started, setStarted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState("idle"); // idle | saving | saved | error
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  // Violation & locking state
  const [violationCount, setViolationCount] = useState(0);
  const [maxViolations, setMaxViolations] = useState(3);
  const [warningModal, setWarningModal] = useState({
    open: false,
    title: "",
    message: "",
    isNotice: false,
  });
  const [lockState, setLockState] = useState({
    open: false,
    count: 0,
    threshold: 3,
    score: undefined,
    maxScore: undefined,
    reason: "",
    message: "",
  });

  // Media, Socket & Recording
  const [socket, setSocket] = useState(null);
  const [mediaStream, setMediaStream] = useState(null);
  const [recordScreen, setRecordScreen] = useState(false);
  const [recordingActive, setRecordingActive] = useState(false);
  const recorderRef = useRef(null);
  const saveTimerRef = useRef(null);
  const questionStartRef = useRef(null);
  const timePerQuestionRef = useRef({});
  const answersRef = useRef([]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  // Fetch exam summary for pre-start verification screen
  useEffect(() => {
    let active = true;
    API.get(`/exams/${id}`)
      .then((res) => {
        if (!active) return;
        setExam(res.data);
        setMaxViolations(res.data?.maxViolations ?? 3);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err.response?.data?.message || "Unable to load examination details."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  // Connect authenticated socket while on exam page
  useEffect(() => {
    const s = createSocket();
    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, []);

  // Announce active session lifecycle on socket
  useEffect(() => {
    if (!socket || !started) return;
    socket.emit("sessionStarted", { examId: id });
    return () => {
      socket.emit("sessionEnded", { examId: id });
    };
  }, [socket, id, started]);

  const cleanupSessionResources = useCallback(async () => {
    if (recorderRef.current) {
      try {
        recorderRef.current.stop();
      } catch {
        /* ignore */
      }
      recorderRef.current = null;
    }
    setRecordingActive(false);
    try {
      await API.post("/sessions/end", { examId: id });
    } catch {
      /* non-fatal */
    }
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, [id]);

  const handleAutoSubmit = useCallback(
    async (outcome) => {
      await cleanupSessionResources();
      setLockState({
        open: true,
        count: outcome?.count ?? violationCount,
        threshold: outcome?.threshold ?? maxViolations,
        score: outcome?.score,
        maxScore: outcome?.maxScore,
        reason: outcome?.reason || "auto_violation",
        message: outcome?.message,
      });
    },
    [cleanupSessionResources, maxViolations, violationCount]
  );

  const handleWarning = useCallback((outcome) => {
    setViolationCount(outcome?.count ?? 0);
    if (outcome?.threshold) setMaxViolations(outcome.threshold);
    setWarningModal({
      open: true,
      title: "Proctoring Alert",
      message: outcome?.message || "Suspicious activity was detected and logged.",
      isNotice: false,
    });
  }, []);

  const handleProctorNotice = useCallback((payload) => {
    setWarningModal({
      open: true,
      title: "Message from Proctor",
      message: payload?.message || "Please follow examination rules.",
      isNotice: true,
    });
  }, []);

  const { report } = useProctoring({
    enabled: started && !lockState.open,
    attemptId,
    examId: id,
    socket,
    mediaStream,
    requestFullscreen: true,
    onWarning: handleWarning,
    onAutoSubmit: handleAutoSubmit,
    onProctorNotice: handleProctorNotice,
  });

  // Listen for direct proctor session termination
  useEffect(() => {
    if (!socket || !started) return;
    const handleForceEnd = (payload) => {
      if (payload?.attemptId && attemptId && String(payload.attemptId) !== String(attemptId)) {
        return;
      }
      handleAutoSubmit({
        count: payload?.violationCount ?? violationCount,
        threshold: payload?.maxViolations ?? maxViolations,
        score: payload?.score,
        maxScore: payload?.maxScore,
        reason: "terminated",
        message:
          payload?.message ||
          "Your examination session was ended by the proctor.",
      });
    };

    socket.on("sessionTerminated", handleForceEnd);
    socket.on("examTerminated", handleForceEnd);
    return () => {
      socket.off("sessionTerminated", handleForceEnd);
      socket.off("examTerminated", handleForceEnd);
    };
  }, [socket, started, attemptId, handleAutoSubmit, violationCount, maxViolations]);

  // Browser lockdown + voice detection while active
  useEffect(() => {
    if (!started || lockState.open) return;
    const stopLockdown = setupBrowserLockdown({
      onViolation: (type) => report(type),
    });
    const stopVoice = setupVoiceDetection({
      onVoiceDetected: () => report(VIOLATION_TYPES.VOICE_DETECTED),
    });
    return () => {
      stopLockdown?.();
      stopVoice?.();
    };
  }, [started, lockState.open, report]);

  // Cleanup recorder & session on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      recorderRef.current?.stop?.();
    };
  }, []);

  // Track time spent per question
  const recordQuestionTime = useCallback((idx) => {
    const now = Date.now();
    if (questionStartRef.current != null) {
      const elapsedSec = Math.max(0, Math.round((now - questionStartRef.current) / 1000));
      timePerQuestionRef.current[idx] =
        (timePerQuestionRef.current[idx] || 0) + elapsedSec;
    }
    questionStartRef.current = now;
  }, []);

  const persistAnswers = useCallback(
    async (nextAnswers) => {
      if (!attemptId || lockState.open) return;
      setSaveStatus("saving");
      try {
        await API.patch(`/attempts/${attemptId}/answers`, {
          answers: nextAnswers,
          timePerQuestion: timePerQuestionRef.current,
        });
        setSaveStatus("saved");
      } catch (err) {
        if (err.response?.status === 409) {
          handleAutoSubmit({
            count: violationCount,
            threshold: maxViolations,
            message: err.response?.data?.message,
          });
          return;
        }
        setSaveStatus("error");
      }
    },
    [attemptId, lockState.open, handleAutoSubmit, violationCount, maxViolations]
  );

  const handleSelectAnswer = (optionText) => {
    if (lockState.open) return;
    const updated = [...answers];
    updated[activeQuestion] = optionText;
    setAnswers(updated);

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      persistAnswers(updated);
    }, 350);
  };

  const handleClearAnswer = () => {
    handleSelectAnswer("");
  };

  const switchQuestion = (nextIdx) => {
    if (!exam?.questions || nextIdx < 0 || nextIdx >= exam.questions.length) return;
    recordQuestionTime(activeQuestion);
    setActiveQuestion(nextIdx);
  };

  const toggleFlag = () => {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(activeQuestion)) next.delete(activeQuestion);
      else next.add(activeQuestion);
      return next;
    });
  };

  const handleStartExam = async () => {
    setStarting(true);
    try {
      // Optional screen capture must be initiated synchronously inside user click gesture
      if (recordScreen) {
        try {
          const rec = await startScreenRecording({
            onChunk: async (chunk, seq) => {
              try {
                await API.post("/recordings/chunk", {
                  examId: id,
                  chunk,
                  seq,
                  mimeType: rec?.mimeType || "video/webm",
                });
              } catch {
                /* keep exam flowing */
              }
            },
            onStop: () => setRecordingActive(false),
          });
          recorderRef.current = rec;
          setRecordingActive(true);
        } catch {
          toast.warning("Screen sharing was declined; continuing with webcam proctoring.");
        }
      }

      const { data } = await API.post(`/attempts/${id}/start`);
      if (data.exam) setExam(data.exam);
      setAttemptId(data.attemptId);
      setDeadlineAt(data.deadlineAt);
      if (data.serverNow) {
        setServerOffsetMs(new Date(data.serverNow).getTime() - Date.now());
      }
      setViolationCount(data.violationCount ?? 0);
      setMaxViolations(data.maxViolations ?? exam?.maxViolations ?? 3);

      const qCount = data.exam?.questions?.length || exam?.questions?.length || 0;
      const initialAnswers = Array.isArray(data.answers)
        ? data.answers
        : new Array(qCount).fill("");
      setAnswers(initialAnswers);
      timePerQuestionRef.current = data.timePerQuestion || {};
      questionStartRef.current = Date.now();

      try {
        await API.post("/sessions/start", { examId: id });
      } catch {
        /* non-fatal */
      }

      document.documentElement.requestFullscreen?.().catch(() => {});
      setStarted(true);
      toast.success(
        data.resumed ? "Resumed active examination session." : "Examination started. Good luck!"
      );
    } catch (err) {
      if (err.response?.status === 409) {
        const d = err.response.data;
        setLockState({
          open: true,
          count: d.violationCount ?? 0,
          threshold: maxViolations,
          score: d.score,
          maxScore: d.maxScore,
          reason: d.submitReason || "submitted",
          message: d.message,
        });
      } else {
        toast.error(err.response?.data?.message || "Could not start examination.");
      }
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitExam = async () => {
    if (submitting || !attemptId) return;
    setConfirmSubmitOpen(false);
    setSubmitting(true);
    recordQuestionTime(activeQuestion);

    try {
      await API.patch(`/attempts/${attemptId}/answers`, {
        answers: answersRef.current,
        timePerQuestion: timePerQuestionRef.current,
      }).catch(() => {});

      const { data } = await API.post(`/attempts/${attemptId}/submit`, {
        answers: answersRef.current,
        timePerQuestion: timePerQuestionRef.current,
      });

      await cleanupSessionResources();
      toast.success(
        `Submitted! Score: ${data.score ?? 0} / ${data.maxScore ?? 0}`
      );
      navigate("/results");
    } catch (err) {
      if (err.response?.status === 409) {
        const d = err.response.data;
        await cleanupSessionResources();
        setLockState({
          open: true,
          count: d.violationCount ?? violationCount,
          threshold: maxViolations,
          score: d.score,
          maxScore: d.maxScore,
          reason: d.submitReason || "submitted",
          message: d.message,
        });
      } else {
        toast.error(err.response?.data?.message || "Submission failed. Please retry.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTimerExpire = useCallback(() => {
    if (!started || lockState.open) return;
    handleSubmitExam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, lockState.open, attemptId]);

  const handleFrameCapture = useCallback(
    (frameDataUrl) => {
      if (!socket || !started || !id) return;
      socket.emit("webcamFrame", {
        examId: id,
        attemptId,
        studentId: user?._id,
        studentName: user?.name,
        frame: frameDataUrl,
      });
    },
    [socket, started, id, attemptId, user]
  );

  const questions = exam?.questions || [];
  const currentQ = questions[activeQuestion];
  const answeredCount = useMemo(
    () => answers.filter((a) => String(a || "").trim() !== "").length,
    [answers]
  );
  const progressPct = questions.length
    ? Math.round((answeredCount / questions.length) * 100)
    : 0;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080b12] text-slate-200">
        <div className="text-center space-y-3">
          <BrandLogo compact />
          <p className="text-xs text-slate-400">Preparing examination environment...</p>
        </div>
      </div>
    );
  }

  if (loadError || !exam) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6fa] p-4 dark:bg-[#080b12]">
        <div className="surface-card max-w-md rounded-2xl p-7 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
            Examination Unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {loadError || "The requested exam could not be found."}
          </p>
          <Link to="/dashboard" className="mt-6 inline-block">
            <Button variant="primary">Back to Dashboard</Button>
          </Link>
        </div>
      </div>
    );
  }

  // ──────────────────────── PRE-START STAGE ────────────────────────
  if (!started) {
    return (
      <div className="min-h-screen bg-[#f4f6fa] text-slate-900 dark:bg-[#080b12] dark:text-slate-100">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-grid-pattern opacity-45 dark:opacity-25"
        />

        <header className="relative border-b border-slate-200/80 bg-white/85 px-6 py-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
          <div className="mx-auto flex max-w-6xl items-center justify-between">
            <BrandLogo subtitle="Exam Readiness Check" />
            <Link to="/dashboard">
              <Button variant="ghost" size="sm" icon={ArrowLeft}>
                Exit to Dashboard
              </Button>
            </Link>
          </div>
        </header>

        <main className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
            {/* Spec Card */}
            <div className="surface-card rounded-2xl p-6 sm:p-7 lg:col-span-7">
              <Badge variant="info">Proctored Assessment</Badge>
              <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
                {exam.title}
              </h1>
              {exam.instructions && (
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {exam.instructions}
                </p>
              )}

              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Duration
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
                    {exam.duration} min
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Questions
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
                    {exam.questionCount ?? questions.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Violation Limit
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold text-amber-600 dark:text-amber-400">
                    T = {maxViolations}
                  </p>
                </div>
              </div>

              <div className="mt-6 space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Integrity & Lockdown Rules
                </h2>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <span>
                      The exam launches in fullscreen mode. Switching tabs, minimizing, or
                      copying content is logged automatically.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <span>
                      Your webcam and microphone monitor face presence, gaze focus, and
                      prohibited mobile phones.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <span>
                      Reaching {maxViolations} recorded violation(s) automatically locks and
                      submits your attempt on the server.
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Camera & Environment Verification */}
            <div className="surface-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Telemetry Check
                  </h2>
                  <Badge variant={mediaStream ? "success" : "warning"}>
                    {mediaStream ? "Camera Ready" : "Check Camera"}
                  </Badge>
                </div>

                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-950 dark:border-slate-800">
                  <WebcamMonitor
                    onStreamReady={setMediaStream}
                    onStreamLost={() => setMediaStream(null)}
                    disabled
                  />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="rounded-xl border border-slate-200/80 p-2.5 dark:border-slate-800">
                    <Camera
                      className={`mx-auto h-4 w-4 ${
                        mediaStream ? "text-emerald-500" : "text-amber-500"
                      }`}
                    />
                    <p className="mt-1 font-semibold">Webcam</p>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 p-2.5 dark:border-slate-800">
                    <Mic className="mx-auto h-4 w-4 text-indigo-500" />
                    <p className="mt-1 font-semibold">Audio Monitor</p>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 p-2.5 dark:border-slate-800">
                    <Maximize2 className="mx-auto h-4 w-4 text-indigo-500" />
                    <p className="mt-1 font-semibold">Fullscreen</p>
                  </div>
                </div>

                <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                  <input
                    type="checkbox"
                    checked={recordScreen}
                    onChange={(e) => setRecordScreen(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <Monitor className="h-4 w-4 shrink-0 text-slate-500" />
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Also record my screen for proctor audit
                  </span>
                </label>
              </div>

              <Button
                variant="primary"
                size="lg"
                disabled={starting}
                onClick={handleStartExam}
                className="mt-6 w-full"
                icon={Play}
              >
                {starting ? "Initializing Session..." : "Start Proctored Exam"}
              </Button>
            </div>
          </div>
        </main>

        <LockScreen
          open={lockState.open}
          count={lockState.count}
          threshold={lockState.threshold}
          score={lockState.score}
          maxScore={lockState.maxScore}
          reason={lockState.reason}
          message={lockState.message}
          onGoToResults={() => navigate("/results")}
        />
      </div>
    );
  }

  // ──────────────────────── ACTIVE PROCTORED EXAM WORKSPACE ────────────────────────
  const ratioColor =
    violationCount >= maxViolations - 1 && violationCount > 0
      ? "text-rose-500"
      : violationCount > 0
        ? "text-amber-500"
        : "text-emerald-500";

  return (
    <div className="min-h-screen bg-[#080b12] text-slate-100">
      {/* Top Examination Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0d1320]/95 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-indigo-400" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate font-display text-sm font-bold text-white sm:text-base">
                  {exam.title}
                </h1>
                <Badge variant="live" className="hidden sm:inline-flex">
                  Monitoring
                </Badge>
              </div>
              <p className="text-[11px] text-slate-400">
                {answeredCount} of {questions.length} answered ({progressPct}%)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {/* Autosave pill */}
            <span className="hidden items-center gap-1.5 text-xs text-slate-400 md:inline-flex">
              <CloudCheck
                className={`h-3.5 w-3.5 ${
                  saveStatus === "saving"
                    ? "animate-pulse text-amber-400"
                    : saveStatus === "error"
                      ? "text-rose-400"
                      : "text-emerald-400"
                }`}
              />
              {saveStatus === "saving"
                ? "Saving..."
                : saveStatus === "error"
                  ? "Sync retry"
                  : "Autosaved"}
            </span>

            {/* Segmented Violation Meter */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5">
              <ShieldAlert className={`h-3.5 w-3.5 ${ratioColor}`} />
              <div className="hidden items-center gap-1 sm:flex">
                {Array.from({ length: Math.min(10, maxViolations) }).map((_, i) => (
                  <span
                    key={i}
                    className={`h-2 w-3 rounded-sm transition-colors ${
                      i < violationCount
                        ? violationCount >= maxViolations - 1
                          ? "bg-rose-500"
                          : "bg-amber-500"
                        : "bg-slate-700"
                    }`}
                  />
                ))}
              </div>
              <span className={`font-mono text-xs font-bold tabular-nums ${ratioColor}`}>
                {violationCount}/{maxViolations}
              </span>
            </div>

            <Timer
              deadlineAt={deadlineAt}
              serverOffsetMs={serverOffsetMs}
              duration={exam.duration}
              onExpire={handleTimerExpire}
              disabled={lockState.open}
            />

            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              aria-label="Toggle support chat"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
            >
              <MessageSquare className="h-3.5 w-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Chat</span>
            </button>

            <Button
              variant="primary"
              size="sm"
              disabled={submitting || lockState.open}
              onClick={() => setConfirmSubmitOpen(true)}
              icon={Send}
            >
              {submitting ? "Submitting..." : "Finish & Submit"}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Question Canvas */}
        <section className="space-y-4 lg:col-span-8">
          {/* Progress strip */}
          <div className="rounded-2xl border border-slate-800/90 bg-[#0f1523] p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Assessment Progress</span>
              <span className="font-mono font-semibold text-indigo-400 tabular-nums">
                {progressPct}% complete
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {currentQ ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeQuestion}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.16 }}
                className="rounded-2xl border border-slate-800/90 bg-[#0f1523] p-6 sm:p-8 shadow-elevated"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 font-mono text-xs font-bold text-indigo-300">
                      Question {activeQuestion + 1} / {questions.length}
                    </span>
                    <span className="text-xs text-slate-400">
                      {currentQ.marks || 1} mark{(currentQ.marks || 1) > 1 ? "s" : ""}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={toggleFlag}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      flagged.has(activeQuestion)
                        ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                        : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {flagged.has(activeQuestion) ? "Marked for Review" : "Mark for Review"}
                  </button>
                </div>

                <h2 className="mt-5 font-display text-lg font-semibold leading-relaxed text-white sm:text-xl">
                  {currentQ.question || currentQ.questionText}
                </h2>

                <div className="mt-6 space-y-3">
                  {(currentQ.options || []).map((option, idx) => {
                    const selected = answers[activeQuestion] === option;
                    return (
                      <button
                        key={`${activeQuestion}-${idx}`}
                        type="button"
                        onClick={() => handleSelectAnswer(option)}
                        className={`flex w-full items-center gap-3.5 rounded-xl border p-4 text-left transition-all ${
                          selected
                            ? "border-indigo-500 bg-indigo-500/15 text-white ring-1 ring-indigo-500/30"
                            : "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:bg-slate-900"
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                            selected
                              ? "bg-indigo-500 text-white"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {LETTERS[idx] || idx + 1}
                        </span>
                        <span className="flex-1 text-sm font-medium">{option}</span>
                        {selected && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-400" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5">
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={activeQuestion === 0}
                    onClick={() => switchQuestion(activeQuestion - 1)}
                    icon={ChevronLeft}
                  >
                    Previous
                  </Button>

                  {answers[activeQuestion] && (
                    <Button variant="ghost" size="sm" onClick={handleClearAnswer}>
                      Clear Selection
                    </Button>
                  )}

                  {activeQuestion < questions.length - 1 ? (
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => switchQuestion(activeQuestion + 1)}
                    >
                      Next Question
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => setConfirmSubmitOpen(true)}
                      icon={Send}
                    >
                      Submit Assessment
                    </Button>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          ) : null}
        </section>

        {/* Right Telemetry & Navigator Column */}
        <aside className="space-y-5 lg:col-span-4">
          {/* Webcam Telemetry Card */}
          <div className="rounded-2xl border border-slate-800/90 bg-[#0f1523] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Live Camera Feed
              </span>
              <div className="flex items-center gap-2">
                {recordingActive && (
                  <Badge variant="danger">
                    <Video className="h-3 w-3" />
                    REC
                  </Badge>
                )}
                <Badge variant={mediaStream ? "live" : "danger"}>
                  {mediaStream ? "Active" : "No Signal"}
                </Badge>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              <WebcamMonitor
                onStreamReady={setMediaStream}
                onStreamLost={() => {
                  setMediaStream(null);
                  report(VIOLATION_TYPES.WEBCAM_LOST);
                }}
                onNoFace={() => report(VIOLATION_TYPES.NO_FACE)}
                onMultipleFaces={() => report(VIOLATION_TYPES.MULTIPLE_FACES)}
                onLookingAway={() => report(VIOLATION_TYPES.LOOKING_AWAY)}
                onMobilePhone={() => report(VIOLATION_TYPES.MOBILE_PHONE)}
                onSuspiciousMovement={() => report(VIOLATION_TYPES.SUSPICIOUS_MOVEMENT)}
                onVirtualCamera={() => report(VIOLATION_TYPES.VIRTUAL_CAMERA)}
                onFrameCapture={handleFrameCapture}
                disabled={lockState.open}
              />
            </div>
          </div>

          {/* Question Navigator Grid */}
          <div className="rounded-2xl border border-slate-800/90 bg-[#0f1523] p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">
                Question Navigator
              </h3>
              <span className="font-mono text-xs text-slate-400">
                {answeredCount}/{questions.length}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-5 gap-2">
              {questions.map((_, idx) => {
                const isCurrent = idx === activeQuestion;
                const isAnswered = String(answers[idx] || "").trim() !== "";
                const isFlagged = flagged.has(idx);

                let style =
                  "border-slate-700/80 bg-slate-900 text-slate-400 hover:border-slate-600";
                if (isCurrent) {
                  style =
                    "border-indigo-400 bg-indigo-600 text-white ring-2 ring-indigo-500/40";
                } else if (isFlagged) {
                  style =
                    "border-amber-500/50 bg-amber-500/15 text-amber-300";
                } else if (isAnswered) {
                  style =
                    "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => switchQuestion(idx)}
                    className={`h-9 rounded-lg border font-mono text-xs font-bold transition ${style}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" /> Current
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/50" /> Answered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/50" /> Review
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-700" /> Unanswered
              </span>
            </div>
          </div>

          {/* Support Chat Panel */}
          {chatOpen && (
            <div className="rounded-2xl border border-slate-800/90 bg-[#0f1523] p-4">
              <ExamChat examId={id} socket={socket} user={user} />
            </div>
          )}
        </aside>
      </main>

      <ConfirmModal
        open={confirmSubmitOpen}
        title="Submit Final Answers?"
        message={`You have answered ${answeredCount} of ${questions.length} questions. Once submitted, your answers are locked and graded immediately.`}
        confirmLabel="Submit Examination"
        onConfirm={handleSubmitExam}
        onCancel={() => setConfirmSubmitOpen(false)}
      />

      <WarningModal
        open={warningModal.open}
        title={warningModal.title}
        message={warningModal.message}
        violationCount={violationCount}
        maxViolations={maxViolations}
        isNotice={warningModal.isNotice}
        onContinue={() =>
          setWarningModal((prev) => ({ ...prev, open: false }))
        }
      />

      <LockScreen
        open={lockState.open}
        count={lockState.count}
        threshold={lockState.threshold}
        score={lockState.score}
        maxScore={lockState.maxScore}
        reason={lockState.reason}
        message={lockState.message}
        onGoToResults={() => navigate("/results")}
      />
    </div>
  );
}
