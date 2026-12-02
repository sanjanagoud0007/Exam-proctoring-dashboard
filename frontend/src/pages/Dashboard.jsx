import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiBookOpen,
  FiClock,
  FiCheckCircle,
  FiActivity,
  FiCamera,
  FiArrowRight,
} from "react-icons/fi";
import API from "../services/api";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonCard } from "../components/ui/Skeleton";
import { AuthContext } from "../context/AuthContext";
import { getApiErrorMessage } from "../utils/apiError";

function getExamActionState(exam) {
  const now = Date.now();
  const attemptStatus = exam.attemptStatus || "none";

  if (attemptStatus === "submitted" || attemptStatus === "auto_submitted") {
    const scoreText =
      exam.score !== null && exam.score !== undefined
        ? `${exam.score}${exam.maxScore ? `/${exam.maxScore}` : ""}`
        : "graded";
    return {
      label: `Submitted — score ${scoreText}`,
      disabled: true,
      variant: "secondary",
      badgeText: attemptStatus === "auto_submitted" ? "auto-submitted" : "submitted",
      badgeVariant: attemptStatus === "auto_submitted" ? "warning" : "success",
      completed: true,
    };
  }

  if (exam.startTime && now < new Date(exam.startTime).getTime()) {
    return {
      label: "Not open yet",
      disabled: true,
      variant: "secondary",
      badgeText: "upcoming",
      badgeVariant: "info",
    };
  }

  if (
    (exam.endTime && now > new Date(exam.endTime).getTime()) ||
    exam.status === "completed"
  ) {
    return {
      label: "Closed",
      disabled: true,
      variant: "secondary",
      badgeText: "closed",
      badgeVariant: "warning",
    };
  }

  if (attemptStatus === "active") {
    return {
      label: "Resume exam",
      disabled: false,
      variant: "primary",
      badgeText: "in progress",
      badgeVariant: "live",
    };
  }

  return {
    label: "Start exam",
    disabled: false,
    variant: "primary",
    badgeText: exam.status || "active",
    badgeVariant: exam.status === "active" ? "live" : "info",
  };
}

const Dashboard = () => {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activity, setActivity] = useState([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [{ data: examData }, { data: attempts }] = await Promise.all([
          API.get("/exams/student"),
          API.get("/attempts"),
        ]);
        setExams(examData);
        setActivity(
          attempts.filter((a) => a.status !== "active").slice(0, 5)
        );
      } catch (e) {
        setError(getApiErrorMessage(e, "Failed to load dashboard"));
      }
      setLoading(false);
    };
    load();
  }, []);

  const upcoming = exams.filter(
    (e) =>
      e.attemptStatus !== "submitted" &&
      e.attemptStatus !== "auto_submitted" &&
      e.status !== "completed"
  ).length;
  const completed = exams.filter(
    (e) =>
      e.attemptStatus === "submitted" ||
      e.attemptStatus === "auto_submitted" ||
      e.status === "completed"
  ).length;

  return (
    <AppLayout title="Dashboard">
      <PageHeader
        title={`Welcome, ${user?.name?.split(" ")[0] || "Student"}`}
        subtitle="Your assigned examinations, deadlines, and recent results"
        action={
          <Button variant="secondary" onClick={() => navigate("/results")}>
            View all results <FiArrowRight size={14} />
          </Button>
        }
      />

      {loading ? (
        <div className="grid gap-4 md:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <GlassCard className="p-6 text-red-600 dark:text-red-400">{error}</GlassCard>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
            <StatCard label="Assigned exams" value={exams.length} icon={FiBookOpen} />
            <StatCard label="Pending" value={upcoming} icon={FiClock} />
            <StatCard label="Completed" value={completed} icon={FiCheckCircle} />
            <StatCard label="Submissions" value={activity.length} icon={FiActivity} />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Assigned examinations
                </h2>
                <span className="text-xs text-slate-500">
                  {exams.length} total
                </span>
              </div>

              {exams.length === 0 ? (
                <EmptyState
                  icon={FiBookOpen}
                  title="No exams assigned"
                  description="Assigned exams will appear here once published by your proctor."
                />
              ) : (
                exams.map((exam) => {
                  const action = getExamActionState(exam);
                  const limit = exam.maxViolations ?? 3;
                  return (
                    <GlassCard
                      key={exam._id}
                      hover={!action.disabled}
                      className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-slate-900 dark:text-white">
                            {exam.title}
                          </h3>
                          <Badge variant={action.badgeVariant} className="capitalize">
                            {action.badgeText}
                          </Badge>
                        </div>

                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                          {exam.duration} min · {exam.questions?.length || 0} questions · Violation limit:{" "}
                          <strong className="text-slate-800 dark:text-slate-200">{limit}</strong>
                        </p>

                        {(exam.startTime || exam.endTime) && (
                          <p className="mt-1 text-xs text-slate-500">
                            {exam.startTime ? `Opens ${new Date(exam.startTime).toLocaleString()}` : ""}
                            {exam.startTime && exam.endTime ? " · " : ""}
                            {exam.endTime ? `Closes ${new Date(exam.endTime).toLocaleString()}` : ""}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {action.completed && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate("/results")}
                          >
                            Details
                          </Button>
                        )}
                        <Button
                          variant={action.variant}
                          disabled={action.disabled}
                          onClick={() => navigate(`/exam/${exam._id}`)}
                        >
                          {action.label}
                        </Button>
                      </div>
                    </GlassCard>
                  );
                })
              )}
            </div>

            <div className="space-y-6">
              <GlassCard>
                <div className="flex items-center gap-2.5 mb-3">
                  <FiCamera className="text-indigo-600 dark:text-indigo-400" size={18} />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Exam readiness checklist
                  </h3>
                </div>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                  <li>• Working webcam required before start</li>
                  <li>• Stay in fullscreen on the exam tab</li>
                  <li>• Stable internet connection</li>
                  <li>• Quiet, well-lit environment</li>
                </ul>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4 w-full"
                  onClick={() => navigate("/profile")}
                >
                  Account settings
                </Button>
              </GlassCard>

              <GlassCard>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                  Recent submissions
                </h3>
                {activity.length === 0 ? (
                  <p className="text-sm text-slate-500">No submissions recorded yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {activity.map((a) => (
                      <li key={a._id} className="py-2.5 first:pt-0 last:pb-0 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {a.examId?.title || "Exam"}
                          </span>
                          <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                            {a.score}
                            {a.maxScore ? `/${a.maxScore}` : ""}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {a.riskLevel} · {a.submitReason || "manual"}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </GlassCard>
            </div>
          </div>
        </>
      )}
    </AppLayout>
  );
};

export default Dashboard;
