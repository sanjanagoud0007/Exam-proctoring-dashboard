import { useContext, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import StudentMultiSelect from "../components/StudentMultiSelect";

const makeBlankQuestion = () => ({
  question: "",
  options: ["", "", "", ""],
  correctAnswer: "",
  marks: 1,
});

function toDateTimeLocal(val) {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function AdminCreateExam() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const { toast } = useToast();

  const rolePrefix = user?.role === "admin" ? "admin" : "proctor";

  const [pageLoading, setPageLoading] = useState(Boolean(id));
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("60");
  const [maxViolations, setMaxViolations] = useState("3");
  const [instructions, setInstructions] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [negativeMarking, setNegativeMarking] = useState(false);
  const [negativeMarkValue, setNegativeMarkValue] = useState("0.25");
  const [questions, setQuestions] = useState([makeBlankQuestion()]);

  const [students, setStudents] = useState([]);
  const [selectedStudents, setSelectedStudents] = useState([]);

  const [aiTopic, setAiTopic] = useState("");
  const [aiCount, setAiCount] = useState("5");
  const [aiDifficulty, setAiDifficulty] = useState("medium");
  const [generating, setGenerating] = useState(false);

  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    API.get("/users/students")
      .then((res) => {
        if (active && Array.isArray(res.data)) {
          setStudents(res.data);
        }
      })
      .catch(() => {});

    if (id) {
      API.get(`/exams/${id}`)
        .then((res) => {
          if (!active) return;
          const ex = res.data;
          setTitle(ex.title || "");
          setDuration(String(ex.duration ?? 60));
          setMaxViolations(String(ex.maxViolations ?? 3));
          setInstructions(ex.instructions || "");
          setStartTime(toDateTimeLocal(ex.startTime));
          setEndTime(toDateTimeLocal(ex.endTime));
          setNegativeMarking(Boolean(ex.negativeMarking));
          setNegativeMarkValue(String(ex.negativeMarkValue ?? 0.25));
          setSelectedStudents(
            (ex.assignedStudents || []).map((s) =>
              typeof s === "object" ? s._id : s
            )
          );
          if (Array.isArray(ex.questions) && ex.questions.length > 0) {
            setQuestions(
              ex.questions.map((q) => ({
                question: q.question || q.questionText || "",
                options:
                  Array.isArray(q.options) && q.options.length >= 2
                    ? [...q.options]
                    : ["", "", "", ""],
                correctAnswer: q.correctAnswer || "",
                marks: q.marks ?? 1,
              }))
            );
          }
        })
        .catch((err) => {
          if (!active) return;
          toast(err.response?.data?.message || "Failed to load exam.", "error");
        })
        .finally(() => {
          if (active) setPageLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [id, toast]);

  const updateQuestion = (idx, patch) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );
  };

  const updateOption = (qIdx, optIdx, val) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const oldVal = q.options[optIdx];
        const nextOptions = [...q.options];
        nextOptions[optIdx] = val;
        return {
          ...q,
          options: nextOptions,
          correctAnswer:
            q.correctAnswer && q.correctAnswer === oldVal
              ? val
              : q.correctAnswer,
        };
      })
    );
  };

  const handleGenerateAi = async () => {
    if (!aiTopic.trim()) {
      toast("Enter a topic for AI question generation.", "warning");
      return;
    }
    setGenerating(true);
    try {
      const { data } = await API.post("/ai/generate-questions", {
        topic: aiTopic.trim(),
        count: Number(aiCount) || 5,
        difficulty: aiDifficulty,
      });
      const generated = (data?.questions || []).map((q) => ({
        question: q.question || q.questionText || "",
        options: Array.isArray(q.options) ? q.options : ["", "", "", ""],
        correctAnswer: q.correctAnswer || "",
        marks: 1,
      }));
      if (generated.length > 0) {
        setQuestions((prev) => {
          const hasOnlyBlank =
            prev.length === 1 && !prev[0].question.trim();
          return hasOnlyBlank ? generated : [...prev, ...generated];
        });
        toast(`Added ${generated.length} generated questions.`, "success");
      }
    } catch (err) {
      toast(err.response?.data?.message || "AI generation failed.", "error");
    } finally {
      setGenerating(false);
    }
  };

  const validateForm = () => {
    if (!title.trim()) return "Exam title is required.";
    const durNum = Number(duration);
    if (!Number.isInteger(durNum) || durNum < 1 || durNum > 600) {
      return "Duration must be between 1 and 600 minutes.";
    }
    const maxV = Number(maxViolations);
    if (!Number.isInteger(maxV) || maxV < 1 || maxV > 10) {
      return "Violation limit must be between 1 and 10.";
    }
    if (startTime && endTime && new Date(endTime) <= new Date(startTime)) {
      return "End time must be after start time.";
    }
    if (questions.length === 0) return "Add at least one question.";
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (!q.question.trim()) {
        return `Question ${i + 1} text is required.`;
      }
      const nonEmpty = q.options.map((o) => o.trim()).filter(Boolean);
      if (nonEmpty.length < 2) {
        return `Question ${i + 1} needs at least 2 options.`;
      }
      if (!q.correctAnswer.trim() || !nonEmpty.includes(q.correctAnswer.trim())) {
        return `Question ${i + 1}: select a valid correct answer.`;
      }
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    const validationError = validateForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    const payload = {
      title: title.trim(),
      duration: Number(duration),
      maxViolations: Number(maxViolations),
      instructions: instructions.trim(),
      negativeMarking,
      negativeMarkValue: Number(negativeMarkValue) || 0.25,
      startTime: startTime ? new Date(startTime).toISOString() : undefined,
      endTime: endTime ? new Date(endTime).toISOString() : undefined,
      questions: questions.map((q) => ({
        question: q.question.trim(),
        options: q.options.map((o) => o.trim()).filter(Boolean),
        correctAnswer: q.correctAnswer.trim(),
        marks: Number(q.marks) || 1,
      })),
    };

    setSaving(true);
    try {
      let savedExamId = id;
      if (isEdit) {
        await API.put(`/exams/${id}`, payload);
      } else {
        const { data } = await API.post("/exams", payload);
        savedExamId = data._id;
      }

      if (savedExamId && selectedStudents.length > 0) {
        await API.post("/exams/assign", {
          examId: savedExamId,
          studentIds: selectedStudents,
        });
      }

      toast(
        isEdit ? "Examination updated!" : "Examination published successfully!",
        "success"
      );
      navigate(`/${rolePrefix}/exams`);
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to save examination.";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout title={isEdit ? "Edit Examination" : "Create Examination"}>
      <PageHeader
        title={isEdit ? "Edit Examination" : "Author New Examination"}
        subtitle="Configure schedule windows, server-enforced violation thresholds, and MCQ items."
        action={
          <Button
            variant="ghost"
            size="sm"
            icon={ArrowLeft}
            onClick={() => navigate(`/${rolePrefix}/exams`)}
          >
            Back to Exams
          </Button>
        }
      />

      {pageLoading ? (
        <GlassCard className="p-8 text-center text-sm text-slate-500">
          Loading examination details...
        </GlassCard>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-6">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          {/* Core Settings Card */}
          <GlassCard className="p-6">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Assessment Configuration
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="md:col-span-2">
                <Input
                  label="Exam Title"
                  placeholder="e.g. JavaScript Fundamentals"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Duration (min)"
                  type="number"
                  min="1"
                  max="600"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                />
                <Input
                  label="Violation Limit (1-10)"
                  type="number"
                  min="1"
                  max="10"
                  value={maxViolations}
                  onChange={(e) => setMaxViolations(e.target.value)}
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                label="Start Window (optional)"
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
              <Input
                label="End Window (optional)"
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Instructions for Candidates
              </label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Proctoring guidelines, permitted materials, or syllabus notes..."
                className="w-full rounded-xl border border-slate-200/90 bg-white p-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-200/80 pt-4 dark:border-slate-800">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={negativeMarking}
                  onChange={(e) => setNegativeMarking(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Enable Negative Marking
              </label>
              {negativeMarking && (
                <div className="w-40">
                  <Input
                    type="number"
                    step="0.25"
                    min="0"
                    placeholder="Penalty"
                    value={negativeMarkValue}
                    onChange={(e) => setNegativeMarkValue(e.target.value)}
                  />
                </div>
              )}
            </div>
          </GlassCard>

          {/* AI Question Assistant */}
          <GlassCard accent className="p-6">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-500" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                AI Question Draft Assistant
              </h2>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <Input
                  placeholder="Topic (e.g. Operating Systems Deadlocks)"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                />
              </div>
              <select
                value={aiDifficulty}
                onChange={(e) => setAiDifficulty(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={aiCount}
                  onChange={(e) => setAiCount(e.target.value)}
                  className="h-10 w-16 rounded-xl border border-slate-200 bg-white px-2.5 text-center font-mono text-sm dark:border-slate-800 dark:bg-slate-900"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="flex-1"
                  disabled={generating}
                  onClick={handleGenerateAi}
                >
                  {generating ? "Drafting..." : "Generate"}
                </Button>
              </div>
            </div>
          </GlassCard>

          {/* Questions Builder */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Questions ({questions.length})
              </h2>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={Plus}
                onClick={() => setQuestions((prev) => [...prev, makeBlankQuestion()])}
              >
                Add Question
              </Button>
            </div>

            {questions.map((q, qIdx) => {
              const filledOpts = q.options.filter((o) => o.trim() !== "");
              return (
                <GlassCard key={qIdx} className="p-5">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                    <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      Question {qIdx + 1}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-xs text-slate-500">
                        Marks:
                        <input
                          type="number"
                          min="1"
                          value={q.marks}
                          onChange={(e) =>
                            updateQuestion(qIdx, { marks: e.target.value })
                          }
                          className="h-7 w-14 rounded-lg border border-slate-200 bg-white px-2 text-center font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                      {questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) =>
                              prev.filter((_, i) => i !== qIdx)
                            )
                          }
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                          aria-label={`Remove question ${qIdx + 1}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <Input
                      placeholder="Question text"
                      value={q.question}
                      onChange={(e) =>
                        updateQuestion(qIdx, { question: e.target.value })
                      }
                    />

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => (
                        <Input
                          key={oIdx}
                          placeholder={`Option ${oIdx + 1}`}
                          value={opt}
                          onChange={(e) =>
                            updateOption(qIdx, oIdx, e.target.value)
                          }
                        />
                      ))}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Correct Answer
                      </label>
                      <select
                        value={q.correctAnswer}
                        onChange={(e) =>
                          updateQuestion(qIdx, { correctAnswer: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="">Select correct option</option>
                        {filledOpts.map((opt, idx) => (
                          <option key={`${idx}-${opt}`} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </GlassCard>
              );
            })}
          </div>

          {/* Cohort Assignment */}
          <GlassCard className="p-6">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Assign Students (Optional)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Select candidates who should immediately see this exam on their dashboard.
            </p>
            <div className="mt-4">
              <StudentMultiSelect
                students={students}
                selectedIds={selectedStudents}
                onChange={setSelectedStudents}
              />
            </div>
          </GlassCard>

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => navigate(`/${rolePrefix}/exams`)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={saving}
              icon={Save}
            >
              {saving
                ? "Saving..."
                : isEdit
                  ? "Save changes"
                  : selectedStudents.length > 0
                    ? "Publish & assign exam"
                    : "Publish exam"}
            </Button>
          </div>
        </form>
      )}
    </AppLayout>
  );
}
