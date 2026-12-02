import { Fragment, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import SearchBar from "../components/ui/SearchBar";
import EmptyState from "../components/ui/EmptyState";
import ConfirmModal from "../components/ConfirmModal";
import StudentMultiSelect from "../components/StudentMultiSelect";
import { FiEdit2, FiTrash2, FiUsers, FiPlus, FiFileText } from "react-icons/fi";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString() : "—");
const fmtTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : "—";

const statusVariant = (s) =>
  s === "active" ? "success" : s === "completed" ? "secondary" : "warning";

const AssignPanel = ({ exam, students, onDone }) => {
  const { toast } = useToast();
  const [selected, setSelected] = useState(
    exam.assignedStudents?.map((s) => s._id || s) || []
  );
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await API.post("/exams/assign", { examId: exam._id, studentIds: selected });
      toast(`Assigned to ${selected.length} student(s)`, "success");
      onDone();
    } catch (err) {
      toast(getApiErrorMessage(err, "Assignment failed"), "error");
    }
    setSaving(false);
  };

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/60">
      <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-3">
        Select students to assign to <strong>{exam.title}</strong>:
      </p>
      <StudentMultiSelect
        students={students}
        selectedIds={selected}
        onChange={setSelected}
        emptyMessage="No students found."
      />
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save assignment"}
        </Button>
        <Button size="sm" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
};

const MyExams = () => {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const { toast } = useToast();
  const isAdmin = user?.role === "admin";
  const home = isAdmin ? "/admin" : "/proctor";

  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [assignTarget, setAssignTarget] = useState(null);

  const fetchExams = useCallback(async () => {
    setError("");
    try {
      const { data } = await API.get("/exams");
      setExams(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load exams"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    API.get("/exams")
      .then(({ data }) => {
        if (active) setExams(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, "Failed to load exams"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    API.get("/users/students")
      .then(({ data }) => {
        if (active) setStudents(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setStudents([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter((e) => e.title?.toLowerCase().includes(q));
  }, [exams, search]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await API.delete(`/exams/${deleteTarget._id}`);
      setExams((prev) => prev.filter((e) => e._id !== deleteTarget._id));
      toast(`Deleted "${deleteTarget.title}"`, "success");
    } catch (err) {
      toast(getApiErrorMessage(err, "Delete failed"), "error");
    }
    setDeleteTarget(null);
  };

  return (
    <AppLayout title={isAdmin ? "All Exams" : "My Exams"}>
      <PageHeader
        title={isAdmin ? "All exams" : "My exams"}
        subtitle={
          isAdmin
            ? "Manage every assessment across the platform"
            : "Create, edit, assign, and manage your assessments"
        }
        action={
          <Button
            icon={FiPlus}
            onClick={() => navigate(`${home}/exams/create`)}
          >
            Create exam
          </Button>
        }
      />

      {exams.length > 0 && (
        <div className="mb-4 max-w-sm">
          <SearchBar
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter exams by title…"
          />
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500 py-8">Loading exams…</p>
      ) : error ? (
        <GlassCard className="p-6 text-sm text-red-600 dark:text-red-400">
          {error}
        </GlassCard>
      ) : exams.length === 0 ? (
        <EmptyState
          icon={FiFileText}
          title="No exams created yet"
          description="Create an MCQ exam with configurable violation limits and assign it to students."
          action={
            <Button
              icon={FiPlus}
              onClick={() => navigate(`${home}/exams/create`)}
            >
              Create your first exam
            </Button>
          }
        />
      ) : (
        <GlassCard className="overflow-x-auto p-0">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Limit</th>
                <th className="py-3 px-4">Assigned</th>
                <th className="py-3 px-4">Attempts</th>
                <th className="py-3 px-4">Time window</th>
                <th className="py-3 px-4">Created</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((exam) => (
                <Fragment key={exam._id}>
                  <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white max-w-[220px] truncate">
                      {exam.title}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={statusVariant(exam.status)} className="capitalize">
                        {exam.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 tabular-nums">{exam.duration} min</td>
                    <td className="py-3 px-4 tabular-nums">{exam.maxViolations ?? 3}</td>
                    <td className="py-3 px-4 tabular-nums">
                      {exam.assignedStudents?.length ?? 0}
                    </td>
                    <td className="py-3 px-4 tabular-nums">
                      {exam.attemptCount ?? 0}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {exam.startTime || exam.endTime
                        ? `${fmtTime(exam.startTime)} → ${fmtTime(exam.endTime)}`
                        : "Any time"}
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {fmtDate(exam.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          title="Edit exam"
                          aria-label={`Edit ${exam.title}`}
                          onClick={() => navigate(`${home}/exams/${exam._id}/edit`)}
                          className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
                        >
                          <FiEdit2 size={15} />
                        </button>
                        <button
                          type="button"
                          title="Assign students"
                          aria-label={`Assign ${exam.title}`}
                          onClick={() =>
                            setAssignTarget(
                              assignTarget?._id === exam._id ? null : exam
                            )
                          }
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <FiUsers size={15} />
                        </button>
                        <button
                          type="button"
                          title="Delete exam"
                          aria-label={`Delete ${exam.title}`}
                          onClick={() => setDeleteTarget(exam)}
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                        >
                          <FiTrash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>

                  {assignTarget?._id === exam._id && (
                    <tr>
                      <td colSpan={9} className="px-4 pb-4">
                        <AssignPanel
                          exam={exam}
                          students={students}
                          onDone={() => {
                            setAssignTarget(null);
                            fetchExams();
                          }}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete exam"
        message="This permanently deletes the exam and all its attempts, drafts, and violation logs."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </AppLayout>
  );
};

export default MyExams;
