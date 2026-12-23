import { useEffect, useState } from "react";
import { Award, Crown, Medal, Trophy } from "lucide-react";
import API from "../services/api";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonTable } from "../components/ui/Skeleton";

export default function Leaderboard() {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [exams, setExams] = useState([]);
  const [examFilter, setExamFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    API.get("/exams")
      .then((res) => {
        if (Array.isArray(res.data)) setExams(res.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const url = examFilter
      ? `/leaderboard?examId=${encodeURIComponent(examFilter)}`
      : "/leaderboard";
    API.get(url)
      .then((res) => {
        if (!active) return;
        setRows(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err.response?.data?.message || "Failed to load leaderboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [examFilter, toast]);

  const topThree = rows.slice(0, 3);

  return (
    <AppLayout title="Leaderboard">
      <PageHeader
        title="Assessment Leaderboard"
        subtitle="Ranked by highest verified score, then fastest completion time."
        action={
          exams.length > 0 && (
            <select
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">All Examinations</option>
              {exams.map((ex) => (
                <option key={ex._id} value={ex._id}>
                  {ex.title}
                </option>
              ))}
            </select>
          )
        }
      />

      {loading ? (
        <SkeletonTable rows={6} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No rankings yet"
          description="Submitted exam scores will populate the leaderboard automatically."
        />
      ) : (
        <div className="space-y-6">
          {/* Podium Top 3 */}
          {topThree.length >= 3 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {topThree.map((item, idx) => {
                const PodiumIcon = idx === 0 ? Crown : idx === 1 ? Medal : Award;
                const badgeVariant =
                  idx === 0 ? "warning" : idx === 1 ? "info" : "neutral";
                const pct = item.maxScore
                  ? Math.round((item.score / item.maxScore) * 100)
                  : 0;
                return (
                  <GlassCard
                    key={`${item.rank}-${item.studentName}`}
                    accent={idx === 0}
                    className="p-5"
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant={badgeVariant}>Rank #{item.rank}</Badge>
                      <PodiumIcon
                        className={`h-5 w-5 ${
                          idx === 0
                            ? "text-amber-500"
                            : idx === 1
                              ? "text-indigo-500"
                              : "text-emerald-500"
                        }`}
                      />
                    </div>
                    <h3 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
                      {item.studentName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.examTitle || "Assessment"}
                    </p>
                    <div className="mt-4 flex items-baseline justify-between">
                      <span className="font-mono text-2xl font-bold text-indigo-600 tabular-nums dark:text-indigo-400">
                        {item.score}/{item.maxScore}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {pct}%
                      </span>
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          )}

          {/* Full Table */}
          <GlassCard className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Rank</th>
                    <th className="px-5 py-3">Candidate</th>
                    <th className="px-5 py-3">Examination</th>
                    <th className="px-5 py-3">Score</th>
                    <th className="px-5 py-3">Integrity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {rows.map((row) => {
                    const pct = row.maxScore
                      ? Math.round((row.score / row.maxScore) * 100)
                      : 0;
                    return (
                      <tr
                        key={`${row.rank}-${row.studentName}-${row.examTitle}`}
                        className="transition hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
                      >
                        <td className="px-5 py-3.5 font-mono font-bold text-slate-900 dark:text-white">
                          #{row.rank}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">
                          {row.studentName}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">
                          {row.examTitle || "Assessment"}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                              {row.score}/{row.maxScore}
                            </span>
                            <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 sm:block dark:bg-slate-800">
                              <div
                                className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <Badge
                            variant={
                              row.riskLevel === "High Risk"
                                ? "danger"
                                : row.riskLevel === "Medium Risk"
                                  ? "warning"
                                  : "success"
                            }
                          >
                            {row.riskLevel || "Low Risk"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      )}
    </AppLayout>
  );
}
