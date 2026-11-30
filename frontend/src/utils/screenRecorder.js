export async function startScreenRecording({ onChunk, onStop } = {}) {
  // NOTE: getDisplayMedia requires a user-gesture — never call from useEffect.
  // This function must be invoked directly from a click/tap handler.
  let displayStream;
  try {
    displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false,
    });
  } catch (err) {
    // Re-throw so callers can distinguish NotAllowedError from other failures
    throw err;
  }

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";

  const recorder = new MediaRecorder(displayStream, { mimeType });

  recorder.ondataavailable = async (e) => {
    if (e.data.size > 0 && onChunk) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result?.split(",")[1];
        if (base64) onChunk(base64);
      };
      reader.readAsDataURL(e.data);
    }
  };

  recorder.onstop = () => {
    displayStream.getTracks().forEach((t) => t.stop());
    onStop?.();
  };

  // Also stop when the user ends sharing via browser UI
  displayStream.getVideoTracks()[0]?.addEventListener("ended", () => {
    if (recorder.state !== "inactive") recorder.stop();
  });

  recorder.start(10000); // 10s chunks

  return {
    stop: () => {
      if (recorder.state !== "inactive") recorder.stop();
    },
    stream: displayStream,
    mimeType,
  };
}
