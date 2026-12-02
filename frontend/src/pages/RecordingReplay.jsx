import { useEffect, useState, useRef } from "react";
import { FiVideo } from "react-icons/fi";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import EmptyState from "../components/ui/EmptyState";
import { chunksToBlobUrl } from "../utils/recordingPlayback";

const RecordingReplay = () => {
  const [list, setList] = useState([]);
  const [selected, setSelected] = useState(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [error, setError] = useState("");
  const videoRef = useRef(null);
  const urlRef = useRef(null);

  useEffect(() => {
    API.get("/recordings")
      .then(({ data }) => setList(Array.isArray(data) ? data : []))
      .catch((err) => setError(getApiErrorMessage(err, "Failed to load recordings")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  const loadRecording = async (id) => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setSelected(id);
    setVideoUrl(null);
    setError("");
    setLoadingVideo(true);
    try {
      const { data } = await API.get(`/recordings/${id}`);
      const url = chunksToBlobUrl(data.chunks, data.mimeType);
      if (url) {
        urlRef.current = url;
        setVideoUrl(url);
      } else {
        setError("Recording contains no playable video chunks.");
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load recording video"));
    }
    setLoadingVideo(false);
  };

  return (
    <AppLayout title="Recordings">
      <PageHeader
        title="Screen recording replay"
        subtitle="Inspect candidate screen recordings captured during monitored exams"
      />

      {loading ? (
        <p className="text-sm text-slate-500">Loading recordings…</p>
      ) : list.length === 0 ? (
        <EmptyState
          icon={FiVideo}
          title={error || "No screen recordings yet"}
          description="Recordings appear here when candidates opt into screen sharing during an exam."
        />
      ) : (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="space-y-2.5 lg:col-span-1 max-h-[70vh] overflow-y-auto">
            {list.map((r) => (
              <button
                key={r._id}
                type="button"
                onClick={() => loadRecording(r._id)}
                className={`w-full text-left rounded-xl border p-4 transition-colors ${
                  selected === r._id
                    ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                }`}
              >
                <p className="font-medium text-sm text-slate-900 dark:text-white">
                  {r.studentId?.name || "Student"}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {r.examId?.title || "Exam"}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {new Date(r.createdAt).toLocaleString()} · {r.chunkCount ?? "?"} chunk(s)
                </p>
              </button>
            ))}
          </div>

          <GlassCard className="lg:col-span-2 flex flex-col justify-center">
            {loadingVideo ? (
              <p className="text-sm text-slate-500 py-20 text-center">
                Assembling recording chunks…
              </p>
            ) : error ? (
              <p className="text-sm text-red-600 dark:text-red-400 py-20 text-center">
                {error}
              </p>
            ) : videoUrl ? (
              <>
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  className="w-full rounded-lg bg-black max-h-[60vh]"
                />
                <p className="mt-3 text-xs text-slate-500">
                  WebM playback recommended in Chrome/Edge.
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-500 py-20 text-center">
                Select a recording from the list to replay.
              </p>
            )}
          </GlassCard>
        </div>
      )}
    </AppLayout>
  );
};

export default RecordingReplay;
