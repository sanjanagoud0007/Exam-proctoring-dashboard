import { useContext, useEffect, useMemo, useState } from "react";
import { Search, ShieldAlert, ShieldCheck } from "lucide-react";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonTable } from "../components/ui/Skeleton";

export default function ViolationsReport() {
  const { user } = useContext(AuthContext);
  const { toast } = useToast();
  const isStaff = user?.role === "admin" || user?.role === "proctor";

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  useEffect(() => {
    let active = true;
    const endpoint = isStaff ? "/proctor" : "/proctor/mine";
    API.get(endpoint)
      .then((res) => {
        if (!active) return;
        setLogs(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err.response?.data?.message || "Failed to load violation audit.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isStaff, toast]);

  const eventTypes = useMemo(() => {
    const set = new Set(logs.map((l) => l.eventType).filter(Boolean));
    return ["all", ...Array.from(set)];
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (typeFilter !== "all" && log.eventType !== typeFilter) return false;
      if (!q) return true;
      return (
        log.eventType?.toLowerCase().includes(q) ||
        log.description?.toLowerCase().includes(q) ||
        log.examId?.title?.toLowerCase().includes(q) ||
        log.studentId?.name?.toLowerCase().includes(q)
      );
    });
  }, [logs, typeFilter, search]);

  return (
    <AppLayout title="Violation Audit">
      <PageHeader
        title={isStaff ? "Proctoring Violation Audit" : "My Integrity Event Log"}
        subtitle="Chronological ledger of proctoring signals recorded by the server."
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Logged Events"
          value={loading ? "—" : logs.length}
          icon={ShieldAlert}
          accentColor="amber"
        />
        <StatCard
          label="Filtered View"
          value={loading ? "—" : filtered.length}
          icon={ShieldCheck}
          accentColor="indigo"
        />
        <StatCard
          label="Distinct Signal Types"
          value={loading ? "—" : Math.max(0, eventTypes.length - 1)}
          icon={ShieldAlert}
          accentColor="rose"
        />
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          {eventTypes.map((t) => (
            <option key={t} value={t}>
              {t === "all" ? "All Event Types" : t}
            </option>
          ))}
        </select>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events, exams, or students..."
            className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No violations recorded"
          description="No integrity flags match your active filter criteria."
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Signal Type</th>
                  {isStaff && <th className="px-5 py-3">Candidate</th>}
                  <th className="px-5 py-3">Exam</th>
                  <th className="px-5 py-3">Description</th>
                  <th className="px-5 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {filtered.map((log) => (
                  <tr
                    key={log._id}
                    className="transition hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
                  >
                    <td className="px-5 py-3">
                      <Badge
                        variant={
                          String(log.eventType).includes("TERMINATED") ||
                          String(log.eventType).includes("PHONE") ||
                          String(log.eventType).includes("MULTIPLE")
                            ? "danger"
                            : "warning"
                        }
                      >
                        {log.eventType}
                      </Badge>
                    </td>
                    {isStaff && (
                      <td className="px-5 py-3 font-semibold text-slate-900 dark:text-white">
                        {log.studentId?.name || "Student"}
                      </td>
                    )}
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                      {log.examId?.title || "Assessment"}
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                      {log.description}
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {log.timestamp
                        ? new Date(log.timestamp).toLocaleString()
                        : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}
    </AppLayout>
  );
}
