import { useContext, useEffect, useState, useMemo } from "react";
import { FiAlertTriangle, FiFilter } from "react-icons/fi";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import { AuthContext } from "../context/AuthContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import SearchBar from "../components/ui/SearchBar";
import EmptyState from "../components/ui/EmptyState";
import { Skeleton } from "../components/ui/Skeleton";
import { VIOLATION_SCORES } from "../utils/cheatingScores";

const typeVariant = (t) => {
  const up = t?.toUpperCase?.() || "";
  if (up.includes("FACE") || up === "NO_FACE") return "danger";
  if (up.includes("TAB") || up === "WINDOW_BLUR" || up === "WEBCAM_LOST") return "warning";
  if (up.includes("PHONE")) return "danger";
  return "neutral";
};

const ViolationsReport = () => {
  const { user } = useContext(AuthContext);
  const isStudent = user?.role === "student";

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    let active = true;
    const endpoint = isStudent ? "/proctor/mine" : "/proctor";
    API.get(endpoint)
      .then(({ data }) => {
        if (active) {
          setLogs(Array.isArray(data) ? data : []);
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setError(getApiErrorMessage(err, "Failed to load violations"));
          setLogs([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isStudent]);

  const types = useMemo(
    () => [...new Set(logs.map((l) => l.eventType).filter(Boolean))],
    [logs]
  );

  const filtered = logs.filter((l) => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      l.description?.toLowerCase().includes(q) ||
      l.eventType?.toLowerCase().includes(q) ||
      l.studentId?.name?.toLowerCase().includes(q) ||
      l.examId?.title?.toLowerCase().includes(q);
    const matchFilter = filter === "all" || l.eventType === filter;
    return matchSearch && matchFilter;
  });

  return (
    <AppLayout title="Violations">
      <PageHeader
        title="Violations report"
        subtitle={
          isStudent
            ? "Your recorded exam integrity events"
            : "Integrity events across your monitored sessions"
        }
      />

      <GlassCard className="mb-6">
        <div className="grid gap-4 md:grid-cols-2">
          <SearchBar
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search violations…"
          />
          <div className="flex items-center gap-2">
            <FiFilter className="text-slate-400" />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent px-4 py-2.5 text-sm"
            >
              <option value="all">All types</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <GlassCard className="p-6 text-red-400">{error}</GlassCard>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FiAlertTriangle}
          title="No violations logged"
          description="Events appear when integrity rules are triggered during exams."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((log, i) => (
            <GlassCard key={log._id || i} hover={false} delay={i * 0.02}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Badge variant={typeVariant(log.eventType)}>
                    {log.eventType}
                  </Badge>
                  <p className="mt-2 text-slate-800 dark:text-slate-100">
                    {log.description}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {!isStudent && (
                      <>Student: {log.studentId?.name || log.studentId || "—"} · </>
                    )}
                    Exam: {log.examId?.title || log.examId || "—"}
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold text-amber-500">
                    +{log.score || VIOLATION_SCORES[log.eventType] || 5} pts
                  </p>
                  <p className="text-slate-500">
                    {new Date(log.timestamp).toLocaleString()}
                  </p>
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </AppLayout>
  );
};

export default ViolationsReport;
