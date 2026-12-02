import { Fragment, useContext, useEffect, useState, useCallback } from "react";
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
import ConfirmModal from "../components/ConfirmModal";
import StudentMultiSelect from "../components/StudentMultiSelect";
import { FiEdit2, FiTrash2, FiUsers, FiPlus } from "react-icons/fi";

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString() : "—");
const fmtTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : "—";

const statusVariant = (s) =>
  s === "active" ? "success" : s === "completed" ? "secondary" : "warning";

// ── Assign panel (inline per-exam) ────────────────────────────────────────────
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
    <div className="mt-3 p-4 rounded-xl bg-slate-800/60 border border-slate-700">
      <p className="text-sm text-slate-400 mb-3">Select students to assign:</p>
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

// ── Main page ─────────────────────────────────────────────────────────────────
const MyExams = () => {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const { toast } = useToast();
  const isAdmin = user?.role === "admin";
  const home = isAdmin ? "/admin" : "/proctor";

  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null); // exam to delete
  const [assignTarget, setAssignTarget] = useState(null); // exam open for inline assign

  const fetchExams = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await API.get("/exams");
      setExams(data);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load exams"));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    API.get("/exams")
      .then(({ data }) => {
        if (active) setExams(data);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, "Failed to load exams"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    API.get("/users/students")
      .then(({ data }) => {
        if (active) setStudents(data);
      })
      .catch(() => {
        if (active) setStudents([]);
      });
    return () => {
      active = false;
    };
  }, []);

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
    <AppLayout title="My Exams">
      <PageHeader
        title={isAdmin ? "All exams" : "My exams"}
        subtitle={isAdmin ? "All exams on the platform" : "Exams you have created"}
        action={
          <Button
            onClick={() => navigate(`${home}/exams/create`)}
            className="flex items-center gap-2"
          >
            <FiPlus size={16} />
            Create exam
          </Button>
        }
      />

      {loading ? (
        <p className="text-slate-400 py-8">Loading…</p>
      ) : error ? (
        <p className="text-red-500 py-4">{error}</p>
      ) : exams.length === 0 ? (
        <GlassCard className="text-center py-16">
          <p className="text-slate-400 mb-4">No exams yet.</p>
          <Button onClick={() => navigate(`${home}/exams/create`)}>
            Create your first exam
          </Button>
        </GlassCard>
      ) : (
        <GlassCard className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-700">
                <th className="pb-3 pr-4">Title</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3 pr-4">Duration</th>
                <th className="pb-3 pr-4">Violation limit</th>
                <th className="pb-3 pr-4">Assigned</th>
                <th className="pb-3 pr-4">Attempts</th>
                <th className="pb-3 pr-4">Time window</th>
                <th className="pb-3 pr-4">Created</th>
                <th className="pb-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((exam) => (
                <Fragment key={exam._id}>
                  <tr className="border-t border-slate-800 align-top">
                    <td className="py-3 pr-4 font-medium text-white max-w-[200px] truncate">
                      {exam.title}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={statusVariant(exam.status)} className="capitalize">
                        {exam.status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4">{exam.duration} min</td>
                    <td className="py-3 pr-4">{exam.maxViolations ?? "—"}</td>
                    <td className="py-3 pr-4">
                      {exam.assignedStudents?.length ?? 0} student(s)
                    </td>
                    <td className="py-3 pr-4">
                      {exam.attemptCount ?? 0}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-400">
                      {exam.startTime || exam.endTime
                        ? `${fmtTime(exam.startTime)} → ${fmtTime(exam.endTime)}`
                        : "Any time"}
                    </td>
                    <td className="py-3 pr-4 text-slate-400">{fmtDate(exam.createdAt)}</td>
                    <td className="py-3">
                      <div className="flex gap-2 flex-wrap">
                        <button
                          title="Edit exam"
                          onClick={() => navigate(`${home}/exams/${exam._id}/edit`)}
                          className="p-1.5 rounded-lg text-indigo-400 hover:bg-indigo-500/10"
                        >
                          <FiEdit2 size={15} />
                        </button>
                        <button
                          title="Assign students"
                          onClick={() =>
                            setAssignTarget(
                              assignTarget?._id === exam._id ? null : exam
                            )
                          }
                          className="p-1.5 rounded-lg text-cyan-400 hover:bg-cyan-500/10"
                        >
                          <FiUsers size={15} />
                        </button>
                        <button
                          title="Delete exam"
                          onClick={() => setDeleteTarget(exam)}
                          className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10"
                        >
                          <FiTrash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>

                  {/* Inline assign panel */}
                  {assignTarget?._id === exam._id && (
                    <tr className="border-t border-slate-800">
                      <td colSpan={9} className="pb-4">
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
        message="This will permanently delete the exam and all its attempts, drafts, and violation logs."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </AppLayout>
  );
};

export default MyExams;
