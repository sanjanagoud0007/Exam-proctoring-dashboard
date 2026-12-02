import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import { getRiskColor } from "../utils/cheatingScores";

const Leaderboard = () => {
  const { t } = useTranslation();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    API.get("/leaderboard")
      .then(({ data }) => setRows(Array.isArray(data) ? data : []))
      .catch((err) => setError(getApiErrorMessage(err, "Failed to load leaderboard")))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppLayout title="Leaderboard">
      <PageHeader
        title={t("leaderboard")}
        subtitle="Completed examination rankings by score and completion time"
      />
      {loading ? (
        <p className="text-sm text-slate-500">Loading leaderboard…</p>
      ) : error ? (
        <GlassCard className="p-6 text-sm text-red-600 dark:text-red-400">
          {error}
        </GlassCard>
      ) : rows.length === 0 ? (
        <GlassCard className="p-10 text-center text-sm text-slate-500">
          No completed examination results yet.
        </GlassCard>
      ) : (
        <GlassCard className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Exam</th>
                <th className="py-3 px-4">Score</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {rows.map((r) => (
                <tr
                  key={`${r.rank}-${r.studentName}-${r.examTitle}-${r.completedAt || ""}`}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <td className="py-3 px-4 font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                    #{r.rank}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                    {r.studentName}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                    {r.examTitle}
                  </td>
                  <td className="py-3 px-4 font-semibold tabular-nums">
                    {r.score} / {r.maxScore}
                  </td>
                  <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-400">
                    {r.durationSeconds ?? "—"}s
                  </td>
                  <td className={`py-3 px-4 font-medium ${getRiskColor(r.riskLevel)}`}>
                    {r.riskLevel}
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

export default Leaderboard;
