import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useParams, useNavigate } from "react-router-dom";
import { createSocket } from "../services/socket";
import { useTranslation } from "react-i18next";
import {
  FiVideo,
  FiVideoOff,
  FiMonitor,
  FiCamera,
  FiShield,
  FiAlertTriangle,
  FiCheckCircle,
  FiCheck,
} from "react-icons/fi";

import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import { useToast } from "../context/ToastContext";
import { AuthContext } from "../context/AuthContext";
import WebcamMonitor from "../components/WebcamMonitor";
import Timer from "../components/Timer";
import WarningModal from "../components/WarningModal";
import LockScreen from "../components/LockScreen";
import ConfirmModal from "../components/ConfirmModal";
import ExamChat from "../components/ExamChat";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import { useProctoring } from "../hooks/useProctoring";
import { setupBrowserLockdown } from "../utils/browserLockdown";
import { setupVoiceDetection } from "../utils/voiceDetection";
import { startScreenRecording } from "../utils/screenRecorder";
import { getRiskLevel } from "../utils/cheatingScores";

const ExamPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const { t } = useTranslation();
  const { toast } = useToast();

  // Pre-start metadata & camera readiness
  const [preExam, setPreExam] = useState(null);
  const [preAttemptInfo, setPreAttemptInfo] = useState(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [checkingCamera, setCheckingCamera] = useState(false);
  const [starting, setStarting] = useState(false);
  const previewVideoRef = useRef(null);
  const previewStreamRef = useRef(null);

  // Active attempt state
  const [exam, setExam] = useState(null);
  const [attemptId, setAttemptId] = useState(null);
  const [deadlineAt, setDeadlineAt] = useState(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loadError, setLoadError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [lockedResult, setLockedResult] = useState(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState("Saved");

  // Server-driven proctoring feedback state
  const [warningOpen, setWarningOpen] = useState(false);
  const [warningTitle, setWarningTitle] = useState("Integrity Warning");
  const [warningIsNotice, setWarningIsNotice] = useState(false);
  const [warningMessage, setWarningMessage] = useState("");
  const [violationCount, setViolationCount] = useState(0);
  const [cheatingScore, setCheatingScore] = useState(0);
  const [riskLevel, setRiskLevel] = useState("Low Risk");
  const [webcamStream, setWebcamStream] = useState(null);

  const [questionStartedAt, setQuestionStartedAt] = useState({});
  const [activeQuestion, setActiveQuestion] = useState(0);
  const [markedForReview, setMarkedForReview] = useState({});

  const [screenShareActive, setScreenShareActive] = useState(false);
  const [screenShareDenied, setScreenShareDenied] = useState(false);

  const answersRef = useRef([]);
  const timePerQuestionRef = useRef({});
  const attemptIdRef = useRef(null);
  const submittedRef = useRef(false);
  const socketRef = useRef(null);
  const [socket, setSocket] = useState(null);
  const examStartRef = useRef(0);
  const recorderRef = useRef(null);
  const saveTimeoutRef = useRef(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    timePerQuestionRef.current = questionStartedAt;
  }, [questionStartedAt]);

  useEffect(() => {
    attemptIdRef.current = attemptId;
  }, [attemptId]);

  const stopPreviewStream = useCallback(() => {
    if (previewStreamRef.current) {
      previewStreamRef.current.getTracks().forEach((tr) => tr.stop());
      previewStreamRef.current = null;
    }
  }, []);

  const checkCamera = useCallback(async () => {
    setCheckingCamera(true);
    setCameraError("");
    stopPreviewStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const liveTrack = stream
        .getVideoTracks()
        .find((tr) => tr.readyState === "live");
      if (!liveTrack) {
        stream.getTracks().forEach((tr) => tr.stop());
        setCameraReady(false);
        setCameraError("No live camera track available.");
        setCheckingCamera(false);
        return;
      }
      previewStreamRef.current = stream;
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = stream;
      }
      setCameraReady(true);
    } catch (err) {
      setCameraReady(false);
      setCameraError(
        err?.name === "NotAllowedError"
          ? "Camera permission denied. Allow camera access in browser settings and retry."
          : "Camera not detected or busy. Connect a webcam and retry."
      );
    }
    setCheckingCamera(false);
  }, [stopPreviewStream]);

  useEffect(() => {
    if (cameraReady && previewVideoRef.current && previewStreamRef.current) {
      previewVideoRef.current.srcObject = previewStreamRef.current;
    }
  }, [cameraReady]);

  useEffect(() => {
    let active = true;
    const loadPreExam = async () => {
      try {
        const [{ data: examMeta }, { data: studentExams }] = await Promise.all([
          API.get(`/exams/${id}`),
          API.get("/exams/student"),
        ]);
        if (!active) return;
        setPreExam(examMeta);
        const match = studentExams.find((e) => e._id === id);
        if (match) {
          setPreAttemptInfo(match);
          if (
            match.attemptStatus === "submitted" ||
            match.attemptStatus === "auto_submitted"
          ) {
            setLockedResult({
              status: match.attemptStatus,
              score: match.score,
              maxScore: match.maxScore,
              submitReason: match.submitReason,
              violationCount: match.violationCount,
            });
            setLoading(false);
            return;
          }
        }
        checkCamera();
      } catch (err) {
        if (!active) return;
        setLoadError(getApiErrorMessage(err, "Could not load exam"));
      }
      if (active) setLoading(false);
    };
    loadPreExam();

    return () => {
      active = false;
      stopPreviewStream();
    };
  }, [id, checkCamera, stopPreviewStream]);

  const maxLimit = exam?.maxViolations ?? preExam?.maxViolations ?? 3;
  const isLocked = Boolean(lockedResult);
  const proctoringEnabled = Boolean(exam && attemptId && !submitted && !isLocked);

  const handleServerWarning = useCallback((data) => {
    if (typeof data.count === "number") setViolationCount(data.count);
    if (typeof data.cheatingScore === "number") setCheatingScore(data.cheatingScore);
    if (data.riskLevel) setRiskLevel(data.riskLevel);
    setWarningTitle("Integrity Warning");
    setWarningIsNotice(false);
    setWarningMessage(data.message || "Proctoring violation recorded.");
    setWarningOpen(true);
  }, []);

  const handleProctorNotice = useCallback((data) => {
    if (typeof data.cheatingScore === "number") setCheatingScore(data.cheatingScore);
    if (data.riskLevel) setRiskLevel(data.riskLevel);
    setWarningTitle(`Proctor Notice${data.proctorName ? ` — ${data.proctorName}` : ""}`);
    setWarningIsNotice(true);
    setWarningMessage(data.message || "Please follow examination guidelines.");
    setWarningOpen(true);
  }, []);

  const handleServerAutoSubmit = useCallback(
    (data) => {
      submittedRef.current = true;
      setSubmitted(true);
      setConfirmSubmitOpen(false);
      setWarningOpen(false);
      recorderRef.current?.stop();
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

      if (typeof data?.count === "number") {
        setViolationCount(data.count);
      }

      const currentAttemptId = attemptIdRef.current;
      if (currentAttemptId) {
        try {
          localStorage.removeItem(`attempt_${currentAttemptId}`);
        } catch {
          // ignore
        }
      }

      setLockedResult({
        status: data?.status || "auto_submitted",
        reason: data?.submitReason || "auto_violation",
        message: data?.message,
        count: data?.count,
        threshold: data?.threshold ?? maxLimit,
        score: data?.score,
        maxScore: data?.maxScore,
      });

      API.post("/sessions/end", { examId: id }).catch(() => {});
    },
    [id, maxLimit]
  );

  const { report: reportViolation } = useProctoring({
    enabled: proctoringEnabled,
    attemptId,
    examId: id,
    socket,
    mediaStream: webcamStream,
    onWarning: handleServerWarning,
    onAutoSubmit: handleServerAutoSubmit,
    onProctorNotice: handleProctorNotice,
  });

  const persistAnswers = useCallback(
    async (targetAttemptId, currentAnswers, currentTiming) => {
      if (!targetAttemptId || submittedRef.current) return;
      setSaveStatus("Saving…");
      try {
        localStorage.setItem(
          `attempt_${targetAttemptId}`,
          JSON.stringify({
            answers: currentAnswers,
            timePerQuestion: currentTiming,
            updatedAt: Date.now(),
          })
        );
      } catch {
        // Ignore storage quota errors
      }
      try {
        await API.patch(`/attempts/${targetAttemptId}/answers`, {
          answers: currentAnswers,
          timePerQuestion: currentTiming,
        });
        setSaveStatus("Saved");
      } catch (err) {
        if (err?.response?.status === 409) {
          handleServerAutoSubmit({
            status: err.response.data?.status || "submitted",
            submitReason: err.response.data?.submitReason,
          });
        } else {
          setSaveStatus("Saved locally");
        }
      }
    },
    [handleServerAutoSubmit]
  );

  const handleStartExam = async () => {
    if (!cameraReady || starting) return;
    setStarting(true);
    try {
      stopPreviewStream();
      const { data } = await API.post(`/attempts/${id}/start`);

      const serverNowMs = Date.parse(data.serverNow);
      const offset = Number.isFinite(serverNowMs) ? serverNowMs - Date.now() : 0;

      let initialAnswers =
        Array.isArray(data.answers) &&
        data.answers.length === data.exam.questions.length
          ? [...data.answers]
          : new Array(data.exam.questions.length).fill("");

      try {
        const localRaw = localStorage.getItem(`attempt_${data.attemptId}`);
        if (localRaw) {
          const parsed = JSON.parse(localRaw);
          if (
            Array.isArray(parsed?.answers) &&
            parsed.answers.length === data.exam.questions.length
          ) {
            const hasLocalProgress = parsed.answers.some(
              (v, idx) => v && !initialAnswers[idx]
            );
            if (hasLocalProgress) {
              initialAnswers = parsed.answers.map(
                (v, idx) => v || initialAnswers[idx] || ""
              );
            }
          }
        }
      } catch {
        // ignore corrupt localStorage
      }

      examStartRef.current = data.startedAt
        ? Date.parse(data.startedAt)
        : Date.now();

      setAttemptId(data.attemptId);
      attemptIdRef.current = data.attemptId;
      setDeadlineAt(data.deadlineAt);
      setServerOffsetMs(offset);
      setViolationCount(data.violationCount ?? 0);
      setCheatingScore(data.cheatingScore ?? 0);
      setRiskLevel(data.riskLevel || getRiskLevel(data.cheatingScore ?? 0));
      setQuestionStartedAt(data.timePerQuestion || {});
      setAnswers(initialAnswers);
      answersRef.current = initialAnswers;
      setExam(data.exam);

      await API.post("/sessions/start", { examId: id });
    } catch (err) {
      if (err?.response?.status === 409) {
        setLockedResult(err.response.data);
      } else {
        toast(getApiErrorMessage(err, "Could not start exam"), "error");
        checkCamera();
      }
    }
    setStarting(false);
  };

  const submitExam = useCallback(async () => {
    const currentAttemptId = attemptIdRef.current;
    if (!currentAttemptId || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitted(true);
    setConfirmSubmitOpen(false);
    recorderRef.current?.stop();
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

    try {
      const { data } = await API.post(`/attempts/${currentAttemptId}/submit`, {
        answers: answersRef.current,
      });

      try {
        localStorage.removeItem(`attempt_${currentAttemptId}`);
      } catch {
        // ignore
      }

      await API.post("/sessions/end", { examId: id }).catch(() => {});
      socketRef.current?.emit("sessionEnded", { examId: id });

      toast(
        `Submitted · Score ${data.score}/${data.maxScore ?? "?"} · ${data.riskLevel}`,
        "success"
      );
      navigate("/results");
    } catch (error) {
      if (error?.response?.status === 409) {
        setLockedResult(error.response.data);
        toast("Attempt was already submitted.", "info");
        navigate("/results");
        return;
      }
      submittedRef.current = false;
      setSubmitted(false);
      toast(getApiErrorMessage(error, "Submit failed"), "error");
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    if (!exam || !attemptId || submitted || isLocked) return;

    const socketInstance = createSocket();
    socketRef.current = socketInstance;
    Promise.resolve().then(() => {
      setSocket(socketInstance);
    });

    socketInstance.on("connect", () => {
      socketInstance.emit("joinAttemptRoom", { attemptId });
      socketInstance.emit("sessionStarted", {
        examId: id,
        studentName: user?.name,
      });
    });

    const lockdownCleanup = setupBrowserLockdown({
      onViolation: (type) => reportViolation(type),
    });

    const voiceCleanup = setupVoiceDetection({
      onVoiceDetected: () => reportViolation("VOICE_DETECTED"),
    });

    const detectVpn = async () => {
      if (!exam.vpnCheck) return;
      try {
        const res = await fetch("https://ipapi.co/json/");
        if (!res.ok) return;
        const data = await res.json();
        const systemTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (data.timezone && systemTimezone !== data.timezone) {
          reportViolation("VPN_PROXY");
        }
      } catch (err) {
        console.warn("VPN/Proxy detection check failed:", err);
      }
    };

    detectVpn();
    const vpnInterval = setInterval(detectVpn, 60000);

    const autosave = setInterval(() => {
      persistAnswers(
        attemptIdRef.current,
        answersRef.current,
        timePerQuestionRef.current
      );
    }, 10000);

    const handleOnline = () => {
      persistAnswers(
        attemptIdRef.current,
        answersRef.current,
        timePerQuestionRef.current
      );
    };
    window.addEventListener("online", handleOnline);

    return () => {
      lockdownCleanup();
      voiceCleanup();
      clearInterval(vpnInterval);
      window.removeEventListener("online", handleOnline);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      recorderRef.current?.stop();
      clearInterval(autosave);
      socketInstance.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [exam, attemptId, submitted, isLocked, id, user?.name, persistAnswers, reportViolation]);

  const handleStartScreenShare = useCallback(async () => {
    if (recorderRef.current || submitted || isLocked) return;
    try {
      const recorder = await startScreenRecording({
        onChunk: async (chunk, seq) => {
          try {
            await API.post("/recordings/chunk", {
              examId: id,
              chunk,
              seq,
              mimeType: "video/webm",
            });
          } catch (e) {
            console.warn("Chunk upload failed:", e);
          }
        },
        onStop: () => setScreenShareActive(false),
      });
      recorderRef.current = recorder;
      setScreenShareActive(true);
      setScreenShareDenied(false);
      toast("Screen recording started", "success");
    } catch (err) {
      const isDenied =
        err?.name === "NotAllowedError" || err?.message?.includes("denied");
      setScreenShareDenied(isDenied);
      toast(
        isDenied
          ? "Screen share permission denied — exam continues without recording"
          : "Screen share unavailable — exam continues",
        "error"
      );
    }
  }, [id, submitted, isLocked, toast]);

  useEffect(() => {
    if (exam) return;
    const tId = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(tId);
  }, [exam]);

  const handleChangeAnswer = useCallback(
    (questionIndex, answer) => {
      if (submitted || isLocked) return;
      const updated = [...answersRef.current];
      updated[questionIndex] = answer;
      setAnswers(updated);
      answersRef.current = updated;
      setSaveStatus("Unsaved changes");

      const updatedTiming = {
        ...timePerQuestionRef.current,
        [questionIndex]:
          timePerQuestionRef.current[questionIndex] ||
          Math.floor((Date.now() - examStartRef.current) / 1000),
      };
      setQuestionStartedAt(updatedTiming);
      timePerQuestionRef.current = updatedTiming;

      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(() => {
        persistAnswers(attemptIdRef.current, updated, updatedTiming);
      }, 1500);
    },
    [submitted, isLocked, persistAnswers]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Loading examination…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
          <p className="text-red-400 mb-4 text-sm">{loadError}</p>
          <Button onClick={() => navigate("/dashboard")}>Back to dashboard</Button>
        </div>
      </div>
    );
  }

  if (!exam && lockedResult) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
          <FiShield className="mx-auto text-amber-400 mb-3" size={32} />
          <h1 className="text-lg font-semibold mb-2">Exam Attempt Locked</h1>
          <p className="text-sm text-slate-300 mb-5">
            Status: <span className="font-semibold capitalize">{lockedResult.status}</span>
            {lockedResult.score !== undefined && lockedResult.score !== null && (
              <>
                {" · "}Score:{" "}
                <span className="font-semibold tabular-nums">
                  {lockedResult.score}
                  {lockedResult.maxScore ? `/${lockedResult.maxScore}` : ""}
                </span>
              </>
            )}
          </p>
          <Button onClick={() => navigate("/results")}>View results</Button>
        </div>
      </div>
    );
  }

  // ── Pre-start gate ──────────────────────────────────────────────────────────
  if (!exam) {
    if (!preExam) {
      return (
        <div className="min-h-screen bg-slate-950 text-red-400 flex items-center justify-center">
          Exam not found
        </div>
      );
    }

    const notOpenYet =
      preExam.startTime && nowMs < new Date(preExam.startTime).getTime();
    const closed =
      (preExam.endTime && nowMs > new Date(preExam.endTime).getTime()) ||
      preExam.status === "completed";
    const isResuming = preAttemptInfo?.attemptStatus === "active";
    const startDisabled = !cameraReady || starting || notOpenYet || closed;

    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-3xl w-full rounded-xl border border-slate-800 bg-slate-900 p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="border-b border-slate-800 pb-4">
            <p className="text-xs font-medium uppercase tracking-wider text-indigo-400">
              Pre-Exam System Check
            </p>
            <h1 className="text-2xl font-semibold mt-1">{preExam.title}</h1>
            <p className="text-sm text-slate-400 mt-1 tabular-nums">
              {preExam.duration} minutes · {preExam.questions?.length || 0} questions · Violation threshold:{" "}
              <strong className="text-amber-400">{preExam.maxViolations ?? 3}</strong>
            </p>
          </div>

          {preExam.instructions && (
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Instructions
              </h2>
              <p className="text-sm text-slate-300 whitespace-pre-wrap">
                {preExam.instructions}
              </p>
            </div>
          )}

          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm space-y-1.5 text-amber-200/90">
            <div className="flex items-center gap-2 font-semibold text-amber-300">
              <FiAlertTriangle size={16} /> Proctoring Rules
            </div>
            <p>• Your webcam must remain live and unobstructed during the entire attempt.</p>
            <p>• Leaving the tab, losing window focus, or disconnecting your camera logs a violation.</p>
            <p>
              • Exceeding <strong>{preExam.maxViolations ?? 3}</strong> violations automatically submits and locks your attempt.
            </p>
            {preExam.vpnCheck && (
              <p>• Third-party IP/timezone check (ipapi.co) is enabled for this exam.</p>
            )}
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 flex flex-col sm:flex-row items-center gap-5">
            <div className="w-56 h-40 rounded-lg bg-black overflow-hidden border border-slate-700 flex items-center justify-center shrink-0">
              {cameraReady ? (
                <video
                  ref={previewVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <FiCamera className="text-slate-600" size={32} />
              )}
            </div>
            <div className="flex-1 space-y-3 text-sm">
              <div className="flex items-center gap-2">
                {cameraReady ? (
                  <>
                    <FiCheckCircle className="text-emerald-400" size={16} />
                    <span className="text-emerald-300 font-medium">
                      Camera is live and verified
                    </span>
                  </>
                ) : (
                  <span className="text-red-400 font-medium">
                    {checkingCamera
                      ? "Requesting camera permission…"
                      : cameraError || "Camera required before starting"}
                  </span>
                )}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={checkCamera}
                disabled={checkingCamera}
              >
                {checkingCamera ? "Checking…" : "Recheck camera"}
              </Button>
            </div>
          </div>

          {(notOpenYet || closed) && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
              {notOpenYet
                ? `This exam opens at ${new Date(preExam.startTime).toLocaleString()}.`
                : "This exam window is closed."}
            </div>
          )}

          <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate("/dashboard")}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleStartExam}
              disabled={startDisabled}
            >
              {starting
                ? "Starting…"
                : isResuming
                  ? "Resume Exam"
                  : "Start Exam"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const answeredCount = answers.filter((a) => Boolean(String(a || "").trim())).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <LockScreen
        open={isLocked}
        count={lockedResult?.count ?? violationCount}
        threshold={lockedResult?.threshold ?? maxLimit}
        score={lockedResult?.score}
        maxScore={lockedResult?.maxScore}
        reason={lockedResult?.reason || lockedResult?.submitReason || "auto_violation"}
        message={lockedResult?.message}
        onGoToResults={() => navigate("/results")}
      />

      <ConfirmModal
        open={confirmSubmitOpen}
        title="Submit examination?"
        confirmLabel="Submit final answers"
        confirmVariant="primary"
        message={`You have answered ${answeredCount} of ${exam.questions.length} question(s). Once submitted, your attempt is locked and cannot be edited.`}
        onCancel={() => setConfirmSubmitOpen(false)}
        onConfirm={() => submitExam()}
      />

      {/* Exam Header Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-900/95 backdrop-blur-sm px-4 py-3">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Badge variant="live">Proctored Session</Badge>
              <span className="text-xs text-slate-400 flex items-center gap-1">
                <FiCheck size={12} className="text-emerald-400" />
                {saveStatus}
              </span>
            </div>
            <h1 className="font-semibold text-base sm:text-lg truncate mt-0.5">
              {exam.title}
            </h1>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs tabular-nums">
              <span className="text-slate-400">{riskLevel} · {cheatingScore} pts · </span>
              <span className={violationCount > 0 ? "text-amber-400 font-semibold" : "text-slate-300"}>
                Violations: {violationCount}/{maxLimit}
              </span>
            </div>

            {!submitted && !isLocked && (
              <button
                type="button"
                onClick={handleStartScreenShare}
                disabled={screenShareActive}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  screenShareActive
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 cursor-default"
                    : screenShareDenied
                    ? "border-red-500/40 bg-red-500/15 text-red-300"
                    : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                {screenShareActive ? (
                  <><FiVideo size={13} /> Screen sharing</>
                ) : screenShareDenied ? (
                  <><FiVideoOff size={13} /> Retry share</>
                ) : (
                  <><FiMonitor size={13} /> Share screen</>
                )}
              </button>
            )}

            <Timer
              deadlineAt={deadlineAt}
              serverOffsetMs={serverOffsetMs}
              duration={exam.duration}
              disabled={submitted || isLocked}
              onExpire={() => submitExam()}
            />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl p-4 lg:p-6">
        <WarningModal
          open={warningOpen && !isLocked}
          title={warningTitle}
          isNotice={warningIsNotice}
          message={warningMessage}
          violationCount={violationCount}
          maxViolations={maxLimit}
          onContinue={() => {
            setWarningOpen(false);
            if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
              document.documentElement.requestFullscreen().catch(() => {});
            }
          }}
        />

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main Question Area */}
          <div className="lg:col-span-2 space-y-5">
            {exam.instructions && (
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-xs sm:text-sm text-slate-400">
                {exam.instructions}
              </div>
            )}

            {exam.questions[activeQuestion] && (
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                {(() => {
                  const q = exam.questions[activeQuestion];
                  const index = activeQuestion;
                  return (
                    <>
                      <div className="flex justify-between items-start gap-4 mb-5 border-b border-slate-800 pb-4">
                        <h2 className="text-lg font-semibold leading-snug">
                          <span className="text-indigo-400 mr-2">Q{index + 1}.</span>
                          {q.question}
                        </h2>
                        <Badge variant="neutral" className="shrink-0">
                          {q.marks || 1} mark{(q.marks || 1) === 1 ? "" : "s"}
                        </Badge>
                      </div>

                      {q.type === "descriptive" || q.type === "coding" ? (
                        <textarea
                          rows={q.type === "coding" ? 12 : 6}
                          value={answers[index] || ""}
                          disabled={submitted || isLocked}
                          onChange={(e) => handleChangeAnswer(index, e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 p-4 font-mono text-sm text-slate-100 outline-none focus:border-indigo-500"
                          placeholder={
                            q.type === "coding"
                              ? "// Write your solution here"
                              : "Type your answer…"
                          }
                        />
                      ) : (
                        <div className="space-y-2.5">
                          {(q.options || []).map((option, oi) => {
                            const selected = answers[index] === option;
                            return (
                              <label
                                key={oi}
                                className={`flex items-center gap-3 rounded-lg border p-3.5 text-sm cursor-pointer transition-colors ${
                                  selected
                                    ? "border-indigo-500 bg-indigo-500/10 text-white"
                                    : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`q-${index}`}
                                  checked={selected}
                                  disabled={submitted || isLocked}
                                  onChange={() => handleChangeAnswer(index, option)}
                                  className="accent-indigo-500"
                                />
                                <span>{option}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={activeQuestion <= 0 || isLocked}
                            onClick={() => setActiveQuestion((i) => i - 1)}
                          >
                            Previous
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={activeQuestion >= exam.questions.length - 1 || isLocked}
                            onClick={() => setActiveQuestion((i) => i + 1)}
                          >
                            Next
                          </Button>
                        </div>

                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() =>
                            setMarkedForReview((m) => ({
                              ...m,
                              [index]: !m[index],
                            }))
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                            markedForReview[index]
                              ? "border-amber-500 bg-amber-500/15 text-amber-300"
                              : "border-slate-700 text-slate-400 hover:text-amber-300"
                          }`}
                        >
                          {markedForReview[index] ? "Marked for review" : "Mark for review"}
                        </button>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-slate-400 tabular-nums">
                Progress: <strong className="text-white">{answeredCount}</strong> / {exam.questions.length} answered
              </p>
              <Button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                disabled={submitted || isLocked}
              >
                {submitted ? "Submitting…" : t("submitExam")}
              </Button>
            </div>
          </div>

          {/* Right Rail: Webcam + Question Palette + Support Chat */}
          <div className="space-y-5">
            <WebcamMonitor
              disabled={submitted || isLocked}
              onStreamReady={(stream) => setWebcamStream(stream)}
              onStreamLost={() => reportViolation("webcam_lost")}
              onNoFace={() => reportViolation("NO_FACE")}
              onMultipleFaces={() => reportViolation("MULTIPLE_FACES")}
              onLookingAway={() => reportViolation("LOOKING_AWAY")}
              onMobilePhone={() => reportViolation("MOBILE_PHONE")}
              onSuspiciousMovement={() => reportViolation("SUSPICIOUS_MOVEMENT")}
              onVirtualCamera={() => reportViolation("VIRTUAL_CAMERA")}
              onFrameCapture={(frame) => {
                socketRef.current?.emit("webcamFrame", {
                  examId: id,
                  studentName: user?.name,
                  frame,
                });
              }}
            />

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Question navigator
              </p>
              <div className="grid grid-cols-5 gap-2">
                {exam.questions.map((_, index) => {
                  const isCurrent = activeQuestion === index;
                  const isAnswered = Boolean(String(answers[index] || "").trim());
                  const isMarked = markedForReview[index];
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setActiveQuestion(index)}
                      className={`h-9 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                        isCurrent
                          ? "border-indigo-500 bg-indigo-600 text-white"
                          : isAnswered
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600"
                      } ${isMarked ? "ring-1 ring-amber-400" : ""}`}
                    >
                      {index + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <ExamChat examId={id} socket={socket} user={user} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ExamPage;
