import { useEffect, useMemo, useState } from "react";
import { Film, Play, Search, Video } from "lucide-react";
import API from "../services/api";
import { useToast } from "../context/ToastContext";
import { chunksToBlobUrl } from "../utils/recordingPlayback";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonCard } from "../components/ui/Skeleton";

export default function RecordingReplay() {
  const { toast } = useToast();

  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [loadingVideo, setLoadingVideo] = useState(false);

  useEffect(() => {
    let active = true;
    API.get("/recordings")
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setRecordings(list);
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err.response?.data?.message || "Failed to load recordings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [toast]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const handleSelectRecording = async (rec) => {
    setSelectedId(rec._id);
    setLoadingVideo(true);
    try {
      const { data } = await API.get(`/recordings/${rec._id}`);
      const nextUrl = chunksToBlobUrl(
        data?.chunks || [],
        data?.mimeType || "video/webm"
      );
      setVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      if (!nextUrl) {
        toast.warning("This recording contains no video chunks.");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load recording.");
    } finally {
      setLoadingVideo(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return recordings;
    return recordings.filter(
      (r) =>
        r.studentId?.name?.toLowerCase().includes(q) ||
        r.examId?.title?.toLowerCase().includes(q)
    );
  }, [recordings, search]);

  const activeRec = recordings.find((r) => r._id === selectedId);

  return (
    <AppLayout title="Session Recordings">
      <PageHeader
        title="Screen Recording Replay"
        subtitle="Inspect uploaded WebM exam screen recordings from proctored sessions."
      />

      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <SkeletonCard />
          </div>
          <div className="lg:col-span-8">
            <SkeletonCard />
          </div>
        </div>
      ) : recordings.length === 0 ? (
        <EmptyState
          icon={Video}
          title="No screen recordings stored"
          description="When students opt in to screen capture during a proctored exam, recordings appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Sidebar list */}
          <GlassCard className="p-4 lg:col-span-4">
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student or exam..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
              {filtered.map((rec) => {
                const isSelected = rec._id === selectedId;
                return (
                  <button
                    key={rec._id}
                    type="button"
                    onClick={() => handleSelectRecording(rec)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-500/12"
                        : "border-slate-200/80 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {rec.studentId?.name || "Student"}
                      </span>
                      <Play className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {rec.examId?.title || "Assessment"}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{rec.chunkCount ?? 0} chunk(s)</span>
                      <span>
                        {rec.createdAt
                          ? new Date(rec.createdAt).toLocaleDateString()
                          : ""}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </GlassCard>

          {/* Media Player */}
          <GlassCard className="p-5 lg:col-span-8">
            {!activeRec ? (
              <div className="flex aspect-video flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-center dark:border-slate-800 dark:bg-slate-900/50">
                <Film className="h-10 w-10 text-slate-400" />
                <p className="mt-3 font-display text-sm font-bold text-slate-700 dark:text-slate-200">
                  Select a recording to replay
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Chunks are assembled securely in-memory for instant scrubbing.
                </p>
              </div>
            ) : (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {activeRec.studentId?.name || "Student"} —{" "}
                      {activeRec.examId?.title || "Assessment"}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Recorded on{" "}
                      {activeRec.createdAt
                        ? new Date(activeRec.createdAt).toLocaleString()
                        : ""}
                    </p>
                  </div>
                  <Badge variant="info">{activeRec.chunkCount ?? 0} chunks</Badge>
                </div>

                {loadingVideo ? (
                  <div className="flex aspect-video items-center justify-center rounded-xl bg-slate-950 text-xs text-slate-400">
                    Assembling WebM stream...
                  </div>
                ) : videoUrl ? (
                  <video
                    key={videoUrl}
                    src={videoUrl}
                    controls
                    className="aspect-video w-full rounded-xl bg-black"
                  />
                ) : (
                  <div className="flex aspect-video items-center justify-center rounded-xl bg-slate-950 text-xs text-slate-400">
                    Recording stream unavailable.
                  </div>
                )}
              </div>
            )}
          </GlassCard>
        </div>
      )}
    </AppLayout>
  );
}
