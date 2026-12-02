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
} from "react-icons/fi";

import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import { useToast } from "../context/ToastContext";
import { AuthContext } from "../context/AuthContext";
import WebcamMonitor from "../components/WebcamMonitor";
import Timer from "../components/Timer";
import WarningModal from "../components/WarningModal";
import LockScreen from "../components/LockScreen";
import ExamChat from "../components/ExamChat";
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

  // Server-driven proctoring feedback state
  const [warningOpen, setWarningOpen] = useState(false);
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

  // Latest-state refs so autosave intervals/debounces never capture stale answers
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

  // Load pre-start exam metadata & check camera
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
    if (typeof data.count === "number") {
      setViolationCount(data.count);
    }
    if (typeof data.cheatingScore === "number") {
      setCheatingScore(data.cheatingScore);
    }
    if (data.riskLevel) {
      setRiskLevel(data.riskLevel);
    }
    setWarningMessage(data.message || "Proctoring violation recorded.");
    setWarningOpen(true);
  }, []);

  const handleServerAutoSubmit = useCallback(
    (data) => {
      submittedRef.current = true;
      setSubmitted(true);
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
        count: data?.count,
        threshold: data?.threshold ?? maxLimit,
        score: data?.score,
        maxScore: data?.maxScore,
      });

      API.post("/sessions/end", { examId: id }).catch(() => {});
    },
    [id, maxLimit]
  );

  // Authoritative Proctoring Agent hook (report §5.3)
  const { report: reportViolation } = useProctoring({
    enabled: proctoringEnabled,
    attemptId,
    examId: id,
    socket,
    mediaStream: webcamStream,
    onWarning: handleServerWarning,
    onAutoSubmit: handleServerAutoSubmit,
  });

  // Persist answers to server + handle 409 lock
  const persistAnswers = useCallback(
    async (targetAttemptId, currentAnswers, currentTiming) => {
      if (!targetAttemptId || submittedRef.current) return;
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
      } catch (err) {
        if (err?.response?.status === 409) {
          handleServerAutoSubmit({
            status: err.response.data?.status || "submitted",
            submitReason: err.response.data?.submitReason,
          });
        }
      }
    },
    [handleServerAutoSubmit]
  );

  // Start or resume attempt from pre-start screen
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

  // Socket connection, auxiliary detectors (lockdown, voice, optional VPN), and autosave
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

  /* ---- Screen share: user-gesture triggered ---- */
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

  // Keep pre-start window check clock updated every 15 s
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
    return <h1 className="text-center mt-10 text-2xl dark:text-white">Loading…</h1>;
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full glass rounded-2xl p-8 text-center">
          <p className="text-red-400 mb-4">{loadError}</p>
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold"
          >
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  // If already submitted/locked BEFORE starting exam
  if (!exam && lockedResult) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full glass rounded-2xl p-8 text-center border border-amber-500/30">
          <FiShield className="mx-auto text-amber-400 mb-3" size={36} />
          <h1 className="text-xl font-bold mb-2">Exam Attempt Locked</h1>
          <p className="text-sm text-slate-300 mb-4">
            Status: <span className="font-semibold capitalize">{lockedResult.status}</span>
            {lockedResult.score !== undefined && lockedResult.score !== null && (
              <>
                {" "}
                · Score: <span className="font-semibold">{lockedResult.score}</span>
                {lockedResult.maxScore ? `/${lockedResult.maxScore}` : ""}
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => navigate("/results")}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold"
          >
            View results
          </button>
        </div>
      </div>
    );
  }

  // ── Pre-start gate with instructions, violation rules & mandatory camera check ──
  if (!exam) {
    if (!preExam) {
      return <h1 className="text-center mt-10 text-red-600">Exam not found</h1>;
    }

    const notOpenYet =
      preExam.startTime && nowMs < new Date(preExam.startTime).getTime();
    const closed =
      (preExam.endTime && nowMs > new Date(preExam.endTime).getTime()) ||
      preExam.status === "completed";
    const isResuming = preAttemptInfo?.attemptStatus === "active";
    const startDisabled = !cameraReady || starting || notOpenYet || closed;

    return (
      <div className="min-h-screen mesh-bg bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-3xl w-full glass rounded-3xl p-6 lg:p-8 border border-slate-800 space-y-6">
          <div>
            <p className="text-xs uppercase tracking-widest text-indigo-400">
              Pre-Exam Verification
            </p>
            <h1 className="text-2xl font-bold mt-1">{preExam.title}</h1>
            <p className="text-sm text-slate-400 mt-1">
              {preExam.duration} minutes · {preExam.questions?.length || 0} questions · Violation limit:{" "}
              <span className="text-amber-400 font-semibold">
                {preExam.maxViolations ?? 3}
              </span>
            </p>
          </div>

          {preExam.instructions && (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-4">
              <h2 className="text-sm font-semibold text-slate-200 mb-1">
                Instructions
              </h2>
              <p className="text-sm text-slate-400 whitespace-pre-wrap">
                {preExam.instructions}
              </p>
            </div>
          )}

          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 text-sm space-y-1.5 text-amber-200/90">
            <div className="flex items-center gap-2 font-semibold text-amber-300">
              <FiAlertTriangle /> Proctoring Rules
            </div>
            <p>• Camera must remain enabled and unobscured throughout the exam.</p>
            <p>• Switching tabs, losing window focus, or disconnecting your webcam logs a violation.</p>
            <p>
              • Exceeding <strong>{preExam.maxViolations ?? 3}</strong> violations automatically submits and locks your attempt.
            </p>
            {preExam.vpnCheck && (
              <p>• Network/IP timezone consistency check (via third-party ipapi.co lookup) is enabled for this exam.</p>
            )}
          </div>

          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col sm:flex-row items-center gap-5">
            <div className="w-56 h-40 rounded-xl bg-black overflow-hidden border border-slate-700 flex items-center justify-center shrink-0">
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
                    <FiCheckCircle className="text-emerald-400" />
                    <span className="text-emerald-300 font-medium">
                      Camera is live and ready
                    </span>
                  </>
                ) : (
                  <span className="text-red-400 font-medium">
                    {checkingCamera
                      ? "Requesting camera access…"
                      : cameraError || "Camera required before starting"}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={checkCamera}
                disabled={checkingCamera}
                className="rounded-xl border border-slate-600 px-3.5 py-2 text-xs font-medium hover:bg-slate-800"
              >
                {checkingCamera ? "Checking…" : "Recheck camera"}
              </button>
            </div>
          </div>

          {(notOpenYet || closed) && (
            <div className="rounded-xl bg-red-500/15 border border-red-500/30 p-3 text-sm text-red-300">
              {notOpenYet
                ? `This exam opens at ${new Date(preExam.startTime).toLocaleString()}.`
                : "This exam window is closed."}
            </div>
          )}

          <div className="flex items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleStartExam}
              disabled={startDisabled}
              className="rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-6 py-3 text-sm font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {starting
                ? "Starting…"
                : isResuming
                  ? "Resume Exam"
                  : "Start Exam"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen mesh-bg bg-slate-950 text-slate-100 selection:bg-indigo-500/30">
      <LockScreen
        open={isLocked}
        count={lockedResult?.count ?? violationCount}
        threshold={lockedResult?.threshold ?? maxLimit}
        score={lockedResult?.score}
        maxScore={lockedResult?.maxScore}
        reason={lockedResult?.reason || lockedResult?.submitReason || "auto_violation"}
        onGoToResults={() => navigate("/results")}
      />

      <div className="sticky top-0 z-50 border-b border-slate-800/80 glass px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-indigo-400">
            Secure exam mode
          </p>
          <h1 className="font-bold text-lg">{exam.title}</h1>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs text-amber-400">
            {riskLevel} · {cheatingScore} pts · Violations:{" "}
            {violationCount}/{maxLimit}
          </span>

          {!submitted && !isLocked && (
            <button
              type="button"
              onClick={handleStartScreenShare}
              disabled={screenShareActive}
              title={
                screenShareActive
                  ? "Screen recording active"
                  : screenShareDenied
                  ? "Permission denied — click to retry"
                  : "Click to start screen recording"
              }
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                screenShareActive
                  ? "bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 cursor-default"
                  : screenShareDenied
                  ? "bg-red-600/20 text-red-300 border border-red-500/40 hover:bg-red-600/30"
                  : "bg-slate-700/60 text-slate-300 border border-slate-600 hover:bg-slate-600/60"
              }`}
            >
              {screenShareActive ? (
                <><FiVideo size={13} className="animate-pulse" /> Recording</>
              ) : screenShareDenied ? (
                <><FiVideoOff size={13} /> Share denied</>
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

      <div className="max-w-5xl mx-auto p-4 lg:p-8">
        <WarningModal
          open={warningOpen && !isLocked}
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

        <div className="flex flex-wrap gap-6 mb-6">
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
          <div className="flex-1 min-w-[240px]">
            <ExamChat examId={id} socket={socket} user={user} />
          </div>
        </div>

        {exam.instructions && (
          <p className="mb-6 text-sm text-slate-400 glass rounded-xl p-4">
            {exam.instructions}
          </p>
        )}

        <div className="flex flex-wrap gap-2 mb-6">
          {exam.questions.map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setActiveQuestion(index)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold border ${
                activeQuestion === index
                  ? "border-indigo-500 bg-indigo-500/20"
                  : "border-slate-700"
              } ${answers[index] ? "text-emerald-400" : ""} ${
                markedForReview[index] ? "ring-1 ring-amber-400" : ""
              }`}
            >
              {index + 1}
            </button>
          ))}
        </div>

        {exam.questions[activeQuestion] && (
          <div className="glass rounded-2xl p-6 ring-2 ring-indigo-500/40">
            {(() => {
              const q = exam.questions[activeQuestion];
              const index = activeQuestion;
              return (
                <>
                  <div className="flex justify-between items-start gap-4 mb-4">
                    <h2 className="text-xl font-semibold">
                      Q{index + 1}. {q.question}
                    </h2>
                    <span className="text-xs uppercase text-slate-500">
                      {q.type || "mcq"} · {q.marks || 1} mark{(q.marks || 1) === 1 ? "" : "s"}
                    </span>
                  </div>

                  {q.type === "descriptive" || q.type === "coding" ? (
                    <textarea
                      rows={q.type === "coding" ? 12 : 6}
                      value={answers[index] || ""}
                      disabled={submitted || isLocked}
                      onChange={(e) =>
                        handleChangeAnswer(index, e.target.value)
                      }
                      className="w-full rounded-xl bg-slate-900 border border-slate-600 p-4 font-mono text-sm"
                      placeholder={
                        q.type === "coding"
                          ? "// Write your solution here"
                          : "Type your answer…"
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      {(q.options || []).map((option, oi) => (
                        <label
                          key={oi}
                          className="flex items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 cursor-pointer hover:border-indigo-500/50"
                        >
                          <input
                            type="radio"
                            name={`q-${index}`}
                            checked={answers[index] === option}
                            disabled={submitted || isLocked}
                            onChange={() =>
                              handleChangeAnswer(index, option)
                            }
                          />
                          {option}
                        </label>
                      ))}
                    </div>
                  )}

                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={activeQuestion <= 0 || isLocked}
                      onClick={() => setActiveQuestion((i) => i - 1)}
                      className="rounded-xl border border-slate-600 px-4 py-2 text-sm"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() =>
                        setMarkedForReview((m) => ({
                          ...m,
                          [index]: !m[index],
                        }))
                      }
                      className="rounded-xl border border-amber-500/50 px-4 py-2 text-sm text-amber-400"
                    >
                      {markedForReview[index] ? "Unmark review" : "Mark for review"}
                    </button>
                    <button
                      type="button"
                      disabled={activeQuestion >= exam.questions.length - 1 || isLocked}
                      onClick={() => setActiveQuestion((i) => i + 1)}
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-sm"
                    >
                      Next
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        <button
          type="button"
          onClick={() => submitExam()}
          disabled={submitted || isLocked}
          className="mt-8 w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-cyan-600 py-4 text-lg font-semibold hover:opacity-90 disabled:opacity-50 transition"
        >
          {submitted ? "Submitting…" : t("submitExam")}
        </button>
      </div>
    </div>
  );
};

export default ExamPage;
