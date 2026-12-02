import { useContext, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { getApiErrorMessage } from "../utils/apiError";
import { Plus, Trash2, Sparkles, Save } from "lucide-react";
import API from "../services/api";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Button from "../components/ui/Button";
import StudentMultiSelect from "../components/StudentMultiSelect";
import { useToast } from "../context/ToastContext";

const emptyQuestion = () => ({
  question: "",
  options: ["", "", "", ""],
  correctAnswer: "",
  marks: 1,
});

function validateExam({ title, duration, maxViolations, questions, startTime, endTime }) {
  if (!title.trim()) return "Exam title is required.";

  const d = Number(duration);
  if (!Number.isInteger(d) || d < 1 || d > 600)
    return "Duration must be between 1 and 600 minutes.";

  const mv = Number(maxViolations);
  if (!Number.isInteger(mv) || mv < 1 || mv > 10)
    return "Violation limit must be between 1 and 10.";

  if (startTime && endTime && new Date(endTime) <= new Date(startTime))
    return "End time must be after start time.";

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    if (!q.question.trim()) return `Question ${i + 1} text is required.`;
    const filled = q.options.map((o) => o.trim()).filter(Boolean);
    if (filled.length < 2) return `Question ${i + 1} needs at least 2 options.`;
    if (!q.correctAnswer.trim()) return `Question ${i + 1}: select the correct answer.`;
    if (!filled.includes(q.correctAnswer.trim()))
      return `Question ${i + 1}: correct answer must match an option.`;
  }

  return null;
}

const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

const AdminCreateExam = () => {
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const isEdit = Boolean(editId);

  const { user, setUser } = useContext(AuthContext);
  const { toast } = useToast();
  const home = user?.role === "proctor" ? "/proctor" : "/admin";

  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState(30);
  const [maxViolations, setMaxViolations] = useState(3);
  const [instructions, setInstructions] = useState("");
  const [negativeMarking, setNegativeMarking] = useState(false);
  const [negativeMarkValue, setNegativeMarkValue] = useState(0.25);
  const [vpnCheck, setVpnCheck] = useState(false);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [questions, setQuestions] = useState([emptyQuestion()]);
  const [questionsLocked, setQuestionsLocked] = useState(false);

  const [aiTopic, setAiTopic] = useState("");
  const [aiCount, setAiCount] = useState(5);
  const [aiDifficulty, setAiDifficulty] = useState("medium");

  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(isEdit);
  const [aiLoading, setAiLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [students, setStudents] = useState([]);
  const [selectedStudents, setSelectedStudents] = useState([]);

  useEffect(() => {
    API.get("/auth/profile")
      .then(({ data }) => {
        const stored = JSON.parse(localStorage.getItem("userInfo") || "{}");
        const updated = { ...stored, ...data, token: stored.token };
        localStorage.setItem("userInfo", JSON.stringify(updated));
        setUser(updated);
      })
      .catch(() => {});

    API.get("/users/students")
      .then(({ data }) => setStudents(data))
      .catch(() => setStudents([]));

    if (isEdit) {
      API.get(`/exams/${editId}`)
        .then(({ data }) => {
          setTitle(data.title || "");
          setDuration(data.duration || 30);
          setMaxViolations(data.maxViolations ?? 3);
          setInstructions(data.instructions || "");
          setNegativeMarking(Boolean(data.negativeMarking));
          setNegativeMarkValue(data.negativeMarkValue || 0.25);
          setVpnCheck(Boolean(data.vpnCheck));
          setStartTime(data.startTime ? data.startTime.slice(0, 16) : "");
          setEndTime(data.endTime ? data.endTime.slice(0, 16) : "");
          setQuestions(
            data.questions?.map((q) => ({
              question: q.question || "",
              options: q.options?.length >= 2 ? q.options : ["", "", "", ""],
              correctAnswer: q.correctAnswer || "",
              marks: q.marks || 1,
            })) || [emptyQuestion()]
          );
          if (data._attemptsExist) setQuestionsLocked(true);
          if (data.assignedStudents?.length) {
            setSelectedStudents(data.assignedStudents.map((s) => s._id || s));
          }
        })
        .catch((err) => {
          setError(getApiErrorMessage(err, "Failed to load exam"));
        })
        .finally(() => setPageLoading(false));
    }
  }, [isEdit, editId, setUser]);

  const updateQuestion = (index, field, value) => {
    setQuestions((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const updateOption = (qIndex, oIndex, value) => {
    setQuestions((prev) => {
      const next = [...prev];
      const opts = [...next[qIndex].options];
      opts[oIndex] = value;
      next[qIndex] = { ...next[qIndex], options: opts };
      return next;
    });
  };

  const addOption = (qIndex) => {
    setQuestions((prev) => {
      const next = [...prev];
      next[qIndex] = { ...next[qIndex], options: [...next[qIndex].options, ""] };
      return next;
    });
  };

  const removeOption = (qIndex, oIndex) => {
    setQuestions((prev) => {
      const next = [...prev];
      const opts = next[qIndex].options.filter((_, i) => i !== oIndex);
      const correct =
        next[qIndex].correctAnswer === next[qIndex].options[oIndex]
          ? ""
          : next[qIndex].correctAnswer;
      next[qIndex] = { ...next[qIndex], options: opts, correctAnswer: correct };
      return next;
    });
  };

  const addQuestion = () => setQuestions((prev) => [...prev, emptyQuestion()]);

  const removeQuestion = (index) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const generateWithAI = async () => {
    if (!aiTopic.trim()) {
      setError("Enter a topic for AI generation.");
      return;
    }
    const count = Math.max(1, Math.min(Number(aiCount) || 5, 20));
    setAiLoading(true);
    setError("");
    setMessage("");
    try {
      const { data } = await API.post("/ai/generate-questions", {
        topic: aiTopic.trim(),
        count,
        difficulty: aiDifficulty,
      });

      const raw = data.questions;
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.questions)
          ? raw.questions
          : [];

      const generated = list.map((q) => {
        const options = (q.options || []).map((o) => String(o).trim()).filter(Boolean);
        const opts = options.length >= 2 ? options : ["Option A", "Option B", "Option C", "Option D"];
        const correct = String(q.correctAnswer || "").trim() || opts[0];
        return {
          question: String(q.question || "").trim(),
          options: opts,
          correctAnswer: opts.includes(correct) ? correct : opts[0],
          marks: 1,
        };
      });

      if (!generated.length) {
        setError("No questions returned. Try again or check backend logs.");
        toast("AI returned no questions", "error");
        return;
      }

      setQuestions(generated);
      const hint = data.message ? ` ${data.message}` : "";
      setMessage(`Loaded ${generated.length} questions (${data.source || "ai"}).${hint}`);
      toast(`Generated ${generated.length} questions`, "success");
    } catch (err) {
      const msg = getApiErrorMessage(err, "AI generation failed");
      setError(msg);
      toast(msg, "error");
    }
    setAiLoading(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");

    const validationError = validateExam({
      title,
      duration,
      maxViolations,
      questions,
      startTime,
      endTime,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        title: title.trim(),
        duration: Number(duration),
        maxViolations: Number(maxViolations),
        instructions: instructions.trim(),
        negativeMarking,
        negativeMarkValue: Number(negativeMarkValue),
        vpnCheck,
        startTime: startTime || null,
        endTime: endTime || null,
      };

      if (!(isEdit && questionsLocked)) {
        payload.questions = questions.map((q) => ({
          question: q.question.trim(),
          options: q.options.map((o) => o.trim()).filter(Boolean),
          correctAnswer: q.correctAnswer.trim(),
          marks: Number(q.marks) || 1,
        }));
      }

      let examId;
      if (isEdit) {
        const { data } = await API.put(`/exams/${editId}`, payload);
        examId = data._id;
        toast("Exam updated", "success");
      } else {
        const { data } = await API.post("/exams", payload);
        examId = data._id;
        toast("Exam created", "success");
      }

      if (selectedStudents.length > 0) {
        await API.post("/exams/assign", {
          examId,
          studentIds: selectedStudents,
        });
        toast(`Assigned to ${selectedStudents.length} student(s)`, "success");
      }

      setTimeout(() => navigate(home + "/exams"), 900);
    } catch (err) {
      const msg = getApiErrorMessage(
        err,
        isEdit ? "Failed to update exam" : "Failed to create exam"
      );
      setError(msg);
    }
    setLoading(false);
  };

  if (pageLoading) {
    return (
      <AppLayout title={isEdit ? "Edit exam" : "Create exam"}>
        <p className="text-sm text-slate-500 p-8">Loading exam…</p>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={isEdit ? "Edit exam" : "Create exam"}>
      <PageHeader
        title={isEdit ? "Edit exam" : "Create exam"}
        subtitle={
          isEdit
            ? "Update exam configuration, schedule, and student assignment"
            : "Configure exam settings, threshold rules, and questions"
        }
        breadcrumbs={[
          { label: "Exams", to: `${home}/exams` },
          { label: isEdit ? "Edit" : "Create" },
        ]}
        action={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate(`${home}/exams`)}
          >
            Back to exams
          </Button>
        }
      />

      <div className="max-w-4xl">
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            {message}
          </div>
        )}

        <form onSubmit={submit} noValidate className="space-y-6">
          <GlassCard>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
              Exam details &amp; proctoring rules
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Title
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputCls}
                  placeholder="e.g. JavaScript Fundamentals"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Duration (minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Violation limit{" "}
                  <span className="text-xs font-normal text-slate-500">
                    (auto-submit when violations exceed this)
                  </span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxViolations}
                  onChange={(e) => setMaxViolations(e.target.value)}
                  className={inputCls}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Allowed range: 1–10. Default: 3.
                </p>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Instructions (optional)
                </label>
                <textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  rows={3}
                  className={inputCls}
                  placeholder="Rules, notes, or guidance for students…"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Start time (optional)
                </label>
                <input
                  type="datetime-local"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  End time (optional)
                </label>
                <input
                  type="datetime-local"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="md:col-span-2 flex flex-wrap items-center gap-6 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={negativeMarking}
                    onChange={(e) => setNegativeMarking(e.target.checked)}
                    className="accent-indigo-600 w-4 h-4"
                  />
                  <span className="text-sm text-slate-700 dark:text-slate-300">
                    Enable negative marking
                  </span>
                </label>
                {negativeMarking && (
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-500">
                      Deduction per wrong answer
                    </label>
                    <input
                      type="number"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={negativeMarkValue}
                      onChange={(e) => setNegativeMarkValue(e.target.value)}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                )}
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vpnCheck}
                    onChange={(e) => setVpnCheck(e.target.checked)}
                    className="accent-indigo-600 w-4 h-4"
                  />
                  <span className="text-sm text-slate-700 dark:text-slate-300">
                    Enable third-party IP/timezone VPN check (disclosed to students)
                  </span>
                </label>
              </div>
            </div>
          </GlassCard>

          {!isEdit && (
            <GlassCard>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <Sparkles size={16} className="text-indigo-600 dark:text-indigo-400" />
                AI question generator
              </h2>
              <div className="grid gap-3 md:grid-cols-4">
                <input
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  className={`md:col-span-2 ${inputCls}`}
                  placeholder="Topic (e.g. React Hooks)"
                />
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={aiCount}
                  onChange={(e) => setAiCount(e.target.value)}
                  className={inputCls}
                  placeholder="Count"
                />
                <select
                  value={aiDifficulty}
                  onChange={(e) => setAiDifficulty(e.target.value)}
                  className={inputCls}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={aiLoading}
                onClick={generateWithAI}
                className="mt-3"
              >
                {aiLoading ? "Generating…" : "Generate & fill questions"}
              </Button>
            </GlassCard>
          )}

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Questions ({questions.length})
              </h2>
              {questionsLocked ? (
                <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  Questions locked — attempts already exist
                </span>
              ) : (
                <Button type="button" variant="secondary" size="sm" onClick={addQuestion}>
                  <Plus size={15} /> Add question
                </Button>
              )}
            </div>

            {questions.map((q, qIndex) => (
              <GlassCard
                key={qIndex}
                className={questionsLocked ? "opacity-75" : ""}
              >
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Question {qIndex + 1}
                  </span>
                  {!questionsLocked && questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeQuestion(qIndex)}
                      className="text-red-500 hover:text-red-600"
                      aria-label="Remove question"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                <textarea
                  value={q.question}
                  onChange={(e) => updateQuestion(qIndex, "question", e.target.value)}
                  rows={2}
                  disabled={questionsLocked}
                  className={`${inputCls} mb-3 disabled:opacity-60`}
                  placeholder="Question text"
                />

                <div className="flex items-center gap-3 mb-3">
                  <label className="text-xs font-medium text-slate-500">Marks</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={q.marks}
                    disabled={questionsLocked}
                    onChange={(e) => updateQuestion(qIndex, "marks", e.target.value)}
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm dark:border-slate-700 dark:bg-slate-950 disabled:opacity-60"
                  />
                </div>

                <p className="text-xs font-medium text-slate-500 mb-2">Options</p>
                <div className="space-y-2 mb-3">
                  {q.options.map((opt, oIndex) => (
                    <div key={oIndex} className="flex gap-2">
                      <input
                        value={opt}
                        disabled={questionsLocked}
                        onChange={(e) => updateOption(qIndex, oIndex, e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 disabled:opacity-60"
                        placeholder={`Option ${oIndex + 1}`}
                      />
                      {!questionsLocked && q.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => removeOption(qIndex, oIndex)}
                          className="text-slate-400 hover:text-red-500 px-2"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {!questionsLocked && (
                  <button
                    type="button"
                    onClick={() => addOption(qIndex)}
                    className="text-xs font-medium text-indigo-600 hover:underline mb-4 dark:text-indigo-400"
                  >
                    + Add option
                  </button>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Correct answer
                  </label>
                  <select
                    value={q.correctAnswer}
                    disabled={questionsLocked}
                    onChange={(e) => updateQuestion(qIndex, "correctAnswer", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 disabled:opacity-60"
                  >
                    <option value="">Select correct option</option>
                    {q.options
                      .map((o) => o.trim())
                      .filter(Boolean)
                      .map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                  </select>
                </div>
              </GlassCard>
            ))}
          </div>

          <GlassCard>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
              Assign to students (optional)
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Select eligible student accounts who should receive this exam.
            </p>
            <StudentMultiSelect
              students={students}
              selectedIds={selectedStudents}
              onChange={setSelectedStudents}
              emptyMessage="No students found. Approve student accounts first, or assign later from My Exams."
            />
          </GlassCard>

          <Button
            type="submit"
            disabled={loading}
            className="w-full py-3 text-sm font-semibold"
          >
            <Save size={16} />
            {loading
              ? isEdit
                ? "Saving…"
                : "Publishing…"
              : isEdit
                ? "Save changes"
                : selectedStudents.length
                  ? "Publish & assign exam"
                  : "Publish exam"}
          </Button>
        </form>
      </div>
    </AppLayout>
  );
};

export default AdminCreateExam;
