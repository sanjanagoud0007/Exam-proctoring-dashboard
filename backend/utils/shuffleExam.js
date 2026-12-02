/**
 * Deterministic student-specific exam shuffling.
 * Uses FNV-1a 32-bit hash over the full studentId + examId string so every
 * student receives a genuinely distinct, reproducible order.
 */

export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const shuffleWithSeed = (arr, initialSeed) => {
  const copy = [...arr];
  let s = (initialSeed >>> 0) || 1;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    // Mulberry32 step for uniform PRNG distribution
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const rand = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    const j = Math.floor(rand * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/**
 * Generate or reconstruct the shuffled exam view for a student.
 * Never includes `correctAnswer` in returned questions.
 */
export const buildStudentExam = (
  exam,
  studentId,
  storedQuestionOrder = null,
  storedOptionOrders = null
) => {
  const baseKey = `${String(studentId)}:${String(exam._id)}`;
  const rawQuestions = exam.questions || [];
  const indices = rawQuestions.map((_, i) => i);

  const validStoredOrder =
    Array.isArray(storedQuestionOrder) &&
    storedQuestionOrder.length === rawQuestions.length;

  const questionOrder = validStoredOrder
    ? [...storedQuestionOrder]
    : shuffleWithSeed(indices, hashSeed(baseKey));

  const optionOrders = [];

  const questions = questionOrder.map((qi, di) => {
    const q = rawQuestions[qi];
    const plain = q?.toObject ? q.toObject() : { ...q };
    // eslint-disable-next-line no-unused-vars
    const { correctAnswer, ...safe } = plain;

    const opts = Array.isArray(safe.options) ? safe.options : [];
    const optIndices = opts.map((_, idx) => idx);

    const hasStoredOpts =
      Array.isArray(storedOptionOrders) &&
      Array.isArray(storedOptionOrders[di]) &&
      storedOptionOrders[di].length === opts.length;

    const optOrder = hasStoredOpts
      ? [...storedOptionOrders[di]]
      : shuffleWithSeed(optIndices, hashSeed(`${baseKey}:q${qi}`));

    optionOrders.push(optOrder);

    return {
      ...safe,
      options: optOrder.map((oi) => opts[oi]),
      _originalIndex: qi,
    };
  });

  return {
    _id: exam._id,
    title: exam.title,
    duration: exam.duration,
    instructions: exam.instructions || "",
    negativeMarking: Boolean(exam.negativeMarking),
    negativeMarkValue: exam.negativeMarkValue ?? 0.25,
    maxViolations: exam.maxViolations ?? 3,
    vpnCheck: Boolean(exam.vpnCheck),
    startTime: exam.startTime,
    endTime: exam.endTime,
    status: exam.status,
    questions,
    questionOrder,
    optionOrders,
  };
};
