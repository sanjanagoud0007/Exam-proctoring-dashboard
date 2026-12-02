import { useCallback, useEffect, useRef } from "react";
import API from "../services/api";
import { getViolationMessage } from "../utils/proctoring";

const CLIENT_UX_DEBOUNCE_MS = 1000;
const SOCKET_ACK_TIMEOUT_MS = 3000;
const TRACK_POLL_INTERVAL_MS = 2000;
const BLUR_GRACE_MS = 80;

/**
 * Browser-native Proctoring Agent hook (report §5.3).
 *
 * Strictly reports events to the server Violation Engine; never decides counts,
 * thresholds, or auto-submission locally.
 */
export function useProctoring({
  enabled,
  attemptId,
  examId,
  socket,
  mediaStream,
  requestFullscreen = true,
  onWarning,
  onAutoSubmit,
  onProctorNotice,
}) {
  const socketRef = useRef(socket);
  const streamRef = useRef(mediaStream);
  const enabledRef = useRef(enabled);
  const callbacksRef = useRef({ onWarning, onAutoSubmit, onProctorNotice });
  const lastReportAtRef = useRef(0);
  const webcamLostReportedRef = useRef(false);
  const lastProcessedCountRef = useRef(0);
  const blurTimerRef = useRef(null);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  useEffect(() => {
    streamRef.current = mediaStream;
    if (mediaStream) {
      webcamLostReportedRef.current = false;
    }
  }, [mediaStream]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    callbacksRef.current = { onWarning, onAutoSubmit, onProctorNotice };
  }, [onWarning, onAutoSubmit, onProctorNotice]);

  const handleEngineOutcome = useCallback((outcome) => {
    if (!outcome || outcome.ignored) return;
    if (outcome.autoSubmitted) {
      callbacksRef.current.onAutoSubmit?.(outcome);
      return;
    }
    if (outcome.warning && outcome.count > lastProcessedCountRef.current) {
      lastProcessedCountRef.current = outcome.count;
      callbacksRef.current.onWarning?.(outcome);
    }
  }, []);

  const report = useCallback(
    (rawType, customMessage) => {
      if (!enabledRef.current || !attemptId) return;

      const now = Date.now();
      if (now - lastReportAtRef.current < CLIENT_UX_DEBOUNCE_MS) {
        return;
      }
      lastReportAtRef.current = now;

      const type = rawType;
      const message = customMessage || getViolationMessage(type);

      const restFallback = async () => {
        try {
          const { data } = await API.post("/proctor", {
            attemptId,
            examId,
            type,
            message,
          });
          handleEngineOutcome(data);
        } catch (err) {
          if (err?.response?.status === 409) {
            callbacksRef.current.onAutoSubmit?.({
              attemptId,
              examId,
              status: err.response.data?.status || "auto_submitted",
              reason: "auto_violation",
            });
          }
        }
      };

      const activeSocket = socketRef.current;
      if (activeSocket?.connected) {
        activeSocket
          .timeout(SOCKET_ACK_TIMEOUT_MS)
          .emit(
            "violation",
            { attemptId, examId, type, message },
            (err, response) => {
              if (err) {
                restFallback();
                return;
              }
              handleEngineOutcome(response);
            }
          );
      } else {
        restFallback();
      }
    },
    [attemptId, examId, handleEngineOutcome]
  );

  // Register socket listeners for server-authoritative `warning` and `autoSubmit`
  useEffect(() => {
    if (!enabled || !socket || !attemptId) return;

    const joinRoom = () => {
      socket.emit("joinAttemptRoom", { attemptId });
    };

    if (socket.connected) {
      joinRoom();
    }
    socket.on("connect", joinRoom);

    const onServerWarning = (data) => {
      if (data?.attemptId && data.attemptId !== attemptId) return;
      if (data?.count > lastProcessedCountRef.current) {
        lastProcessedCountRef.current = data.count;
        callbacksRef.current.onWarning?.(data);
      }
    };

    const onServerAutoSubmit = (data) => {
      if (data?.attemptId && data.attemptId !== attemptId) return;
      callbacksRef.current.onAutoSubmit?.(data);
    };

    const onServerNotice = (data) => {
      if (data?.attemptId && data.attemptId !== attemptId) return;
      callbacksRef.current.onProctorNotice?.(data);
    };

    socket.on("warning", onServerWarning);
    socket.on("autoSubmit", onServerAutoSubmit);
    socket.on("proctorNotice", onServerNotice);

    return () => {
      socket.off("connect", joinRoom);
      socket.off("warning", onServerWarning);
      socket.off("autoSubmit", onServerAutoSubmit);
      socket.off("proctorNotice", onServerNotice);
    };
  }, [enabled, socket, attemptId]);

  // Browser visibility, window blur, fullscreen, offline listeners
  useEffect(() => {
    if (!enabled || !attemptId) return;

    const handleVisibilityChange = () => {
      if (document.hidden || document.visibilityState === "hidden") {
        if (blurTimerRef.current) {
          clearTimeout(blurTimerRef.current);
          blurTimerRef.current = null;
        }
        report("tab_switch");
      }
    };

    const handleBlur = () => {
      // Wait briefly so a tab switch triggers visibilitychange (`tab_switch`) first
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      blurTimerRef.current = setTimeout(() => {
        blurTimerRef.current = null;
        if (!document.hidden && document.visibilityState === "visible") {
          report("window_blur");
        }
      }, BLUR_GRACE_MS);
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        report("FULLSCREEN_EXIT");
      }
    };

    const handleOffline = () => {
      report("OFFLINE");
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("offline", handleOffline);

    if (requestFullscreen && document.documentElement?.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }

    return () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("offline", handleOffline);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [enabled, attemptId, requestFullscreen, report]);

  // Monitor webcam video track (`ended`, `mute`, and 2 s `readyState` poll)
  useEffect(() => {
    if (!enabled || !attemptId) return;

    const checkTracks = () => {
      const stream = streamRef.current;
      if (!stream) return;
      const tracks = stream.getVideoTracks();
      const healthy =
        tracks.length > 0 &&
        tracks.every((t) => t.readyState === "live" && !t.muted);

      if (!healthy && !webcamLostReportedRef.current) {
        webcamLostReportedRef.current = true;
        report("webcam_lost");
      } else if (healthy) {
        webcamLostReportedRef.current = false;
      }
    };

    const handleTrackLost = () => {
      if (!webcamLostReportedRef.current) {
        webcamLostReportedRef.current = true;
        report("webcam_lost");
      }
    };

    const tracks = streamRef.current?.getVideoTracks() || [];
    tracks.forEach((t) => {
      t.addEventListener("ended", handleTrackLost);
      t.addEventListener("mute", handleTrackLost);
    });

    const pollId = setInterval(checkTracks, TRACK_POLL_INTERVAL_MS);

    return () => {
      clearInterval(pollId);
      tracks.forEach((t) => {
        t.removeEventListener("ended", handleTrackLost);
        t.removeEventListener("mute", handleTrackLost);
      });
    };
  }, [enabled, attemptId, mediaStream, report]);

  // Stop all media tracks if hook unmounts or attempt locks
  useEffect(() => {
    if (!enabled && streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [enabled]);

  return { report };
}

export default useProctoring;
