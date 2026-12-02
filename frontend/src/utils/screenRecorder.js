export async function startScreenRecording({ onChunk, onStop } = {}) {
  // NOTE: getDisplayMedia requires a user-gesture — never call from useEffect.
  const displayStream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false,
  });

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";

  const recorder = new MediaRecorder(displayStream, { mimeType });
  let seq = 0;

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0 && onChunk) {
      const currentSeq = seq;
      seq += 1;
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result?.split(",")[1];
        if (base64) onChunk(base64, currentSeq);
      };
      reader.readAsDataURL(e.data);
    }
  };

  recorder.onstop = () => {
    displayStream.getTracks().forEach((t) => t.stop());
    onStop?.();
  };

  displayStream.getVideoTracks()[0]?.addEventListener("ended", () => {
    if (recorder.state !== "inactive") recorder.stop();
  });

  recorder.start(10000); // 10 s chunks

  return {
    stop: () => {
      if (recorder.state !== "inactive") recorder.stop();
    },
    stream: displayStream,
    mimeType,
  };
}
