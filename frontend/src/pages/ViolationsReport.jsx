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
  if (up.includes("FACE") || up.includes("TERMINATED") || up.includes("PHONE"))
    return "danger";
  if (up.includes("TAB") || up.includes("BLUR") || up.includes("WEBCAM") || up.includes("WARNING"))
    return "warning";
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
        title="Violation audit log"
        subtitle={
          isStudent
            ? "Your recorded examination integrity events"
            : "Server-timestamped integrity events across your monitored examinations"
        }
      />

      <GlassCard className="mb-6">
        <div className="grid gap-4 md:grid-cols-2">
          <SearchBar
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by event, description, exam, or student…"
          />
          <div className="flex items-center gap-2">
            <FiFilter className="text-slate-400 shrink-0" />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="all">All event types ({logs.length})</option>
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
        <GlassCard className="p-6 text-sm text-red-600 dark:text-red-400">
          {error}
        </GlassCard>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FiAlertTriangle}
          title="No violations logged"
          description="Events appear here whenever integrity rules are triggered during an exam."
        />
      ) : (
        <GlassCard className="overflow-x-auto p-0">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Details</th>
                {!isStudent && <th className="py-3 px-4">Student</th>}
                <th className="py-3 px-4">Exam</th>
                <th className="py-3 px-4">Weight</th>
                <th className="py-3 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((log, i) => (
                <tr key={log._id || i} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4">
                    <Badge variant={typeVariant(log.eventType)}>
                      {log.eventType}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                    {log.description || "—"}
                  </td>
                  {!isStudent && (
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      {log.studentId?.name || "—"}
                    </td>
                  )}
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                    {log.examId?.title || "—"}
                  </td>
                  <td className="py-3 px-4 font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    +{log.score || VIOLATION_SCORES[log.eventType] || 5}
                  </td>
                  <td className="py-3 px-4 text-right text-xs text-slate-500 tabular-nums">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}
    </AppLayout>
  );
};

export default ViolationsReport;
