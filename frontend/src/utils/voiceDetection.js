export function setupVoiceDetection({ onVoiceDetected, threshold = 0.02 }) {
  let audioContext;
  let analyser;
  let source;
  let micStream;
  let rafId;
  let streak = 0;
  let disposed = false;

  const stopTracks = (stream) => {
    stream?.getTracks().forEach((track) => track.stop());
  };

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      if (disposed) {
        stopTracks(stream);
        return;
      }
      micStream = stream;
      audioContext = new AudioContext();
      analyser = audioContext.createAnalyser();
      source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      analyser.fftSize = 512;
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (disposed) return;
        analyser.getByteFrequencyData(data);
        const avg =
          data.reduce((a, b) => a + b, 0) / data.length / 255;
        if (avg > threshold) {
          streak += 1;
          if (streak >= 8) {
            streak = 0;
            onVoiceDetected?.();
          }
        } else {
          streak = 0;
        }
        rafId = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {
      console.warn("Voice detection unavailable", e);
    }
  };

  start();

  return () => {
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    source?.disconnect();
    stopTracks(micStream);
    audioContext?.close?.().catch(() => {});
  };
}
