import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ClipboardList,
  Clock,
  Edit3,
  FilePlus2,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import StudentMultiSelect from "../components/StudentMultiSelect";
import ConfirmModal from "../components/ConfirmModal";
import { SkeletonCard } from "../components/ui/Skeleton";

export default function MyExams() {
  const { user } = useContext(AuthContext);
  const { toast } = useToast();

  const rolePrefix = user?.role === "admin" ? "admin" : "proctor";

  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  const [assigningExam, setAssigningExam] = useState(null);
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [savingAssign, setSavingAssign] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [examRes, studRes] = await Promise.all([
        API.get("/exams"),
        API.get("/users/students"),
      ]);
      setExams(Array.isArray(examRes.data) ? examRes.data : []);
      setStudents(Array.isArray(studRes.data) ? studRes.data : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load examinations.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAssignPanel = (exam) => {
    setAssigningExam(exam);
    const existingIds = (exam.assignedStudents || []).map((s) =>
      typeof s === "object" ? s._id : s
    );
    setSelectedStudents(existingIds);
  };

  const handleSaveAssign = async () => {
    if (!assigningExam) return;
    setSavingAssign(true);
    try {
      await API.post("/exams/assign", {
        examId: assigningExam._id,
        studentIds: selectedStudents,
      });
      toast.success(`Updated cohort assignment for "${assigningExam.title}".`);
      setAssigningExam(null);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Assignment failed.");
    } finally {
      setSavingAssign(false);
    }
  };

  const handleDeleteExam = async () => {
    if (!deleteTarget) return;
    try {
      await API.delete(`/exams/${deleteTarget._id}`);
      setExams((prev) => prev.filter((e) => e._id !== deleteTarget._id));
      toast.success(`Deleted "${deleteTarget.title}".`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Delete failed.");
    } finally {
      setDeleteTarget(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = exams.filter((ex) => {
      if (statusTab !== "all" && (ex.status || "upcoming") !== statusTab) {
        return false;
      }
      if (!q) return true;
      return (
        ex.title?.toLowerCase().includes(q) ||
        ex.instructions?.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "title") {
        return String(a.title || "").localeCompare(String(b.title || ""));
      }
      if (sortBy === "duration") {
        return (Number(b.duration) || 0) - (Number(a.duration) || 0);
      }
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }, [exams, statusTab, search, sortBy]);

  return (
    <AppLayout title="Examinations">
      <PageHeader
        title="Examination Repository"
        subtitle="Manage published assessments, violation thresholds, and assigned student cohorts."
        action={
          <Link to={`/${rolePrefix}/exams/create`}>
            <Button variant="primary" size="md" icon={FilePlus2}>
              Create Exam
            </Button>
          </Link>
        }
      />

      {/* Filter Bar */}
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: "All" },
            { id: "active", label: "Active" },
            { id: "upcoming", label: "Upcoming" },
            { id: "completed", label: "Completed" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusTab === tab.id
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exams..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="newest">Sort: Newest</option>
            <option value="title">Sort: Title A–Z</option>
            <option value="duration">Sort: Longest Duration</option>
          </select>
        </div>
      </div>

      {/* Inline Cohort Assignment Drawer */}
      {assigningExam && (
        <GlassCard accent className="mb-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Assign Students — {assigningExam.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose the students permitted to launch this examination.
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAssigningExam(null)}
            >
              Close
            </Button>
          </div>
          <div className="mt-4">
            <StudentMultiSelect
              students={students}
              selectedIds={selectedStudents}
              onChange={setSelectedStudents}
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAssigningExam(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={savingAssign}
              onClick={handleSaveAssign}
            >
              {savingAssign ? "Saving..." : "Save Assignment"}
            </Button>
          </div>
        </GlassCard>
      )}

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No examinations found"
          description="Create a new assessment or adjust your current status filter."
          action={
            <Link to={`/${rolePrefix}/exams/create`}>
              <Button variant="primary" icon={FilePlus2}>
                Create Exam
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((exam) => (
            <GlassCard key={exam._id} hover className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <Badge
                  variant={
                    exam.status === "active"
                      ? "live"
                      : exam.status === "completed"
                        ? "success"
                        : "info"
                  }
                  className="capitalize"
                >
                  {exam.status || "upcoming"}
                </Badge>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5" />
                  {exam.duration} min
                </span>
              </div>

              <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                {exam.title}
              </h3>
              {exam.instructions && (
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {exam.instructions}
                </p>
              )}

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-200/70 bg-slate-50/70 p-2.5 text-center text-[11px] dark:border-slate-800 dark:bg-slate-900/60">
                <div>
                  <span className="text-slate-400">Questions</span>
                  <p className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {exam.questions?.length ?? 0}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Threshold</span>
                  <p className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    T = {exam.maxViolations ?? 3}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Assigned</span>
                  <p className="inline-flex items-center justify-center gap-1 font-mono font-bold text-slate-800 dark:text-slate-200">
                    <Users className="h-3 w-3 text-indigo-500" />
                    {exam.assignedStudents?.length ?? 0}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-slate-200/70 pt-3.5 dark:border-slate-800">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  icon={UserPlus}
                  onClick={() => openAssignPanel(exam)}
                >
                  Assign
                </Button>
                <Link to={`/${rolePrefix}/exams/${exam._id}/edit`}>
                  <Button variant="ghost" size="sm" aria-label={`Edit ${exam.title}`}>
                    <Edit3 className="h-4 w-4" />
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${exam.title}`}
                  onClick={() => setDeleteTarget(exam)}
                  className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Examination?"
        message={`Delete "${deleteTarget?.title}"? Students will no longer be able to access or submit it.`}
        confirmLabel="Delete Exam"
        confirmVariant="danger"
        onConfirm={handleDeleteExam}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
