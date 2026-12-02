/**
 * Server-authoritative exam grading.
 * Always scores against the server-stored `questionOrder` (never client-supplied).
 */
export const calculateExamScore = (exam, answers, storedQuestionOrder) => {
  let score = 0;
  let maxScore = 0;
  let mcqTotal = 0;
  let mcqCorrect = 0;

  const questions = exam?.questions || [];
  const validStored =
    Array.isArray(storedQuestionOrder) &&
    storedQuestionOrder.length === questions.length &&
    new Set(storedQuestionOrder).size === questions.length &&
    storedQuestionOrder.every(
      (idx) => Number.isInteger(idx) && idx >= 0 && idx < questions.length
    );

  const order = validStored
    ? storedQuestionOrder
    : questions.map((_, i) => i);

  order.forEach((originalIndex, displayIndex) => {
    const q = questions[originalIndex];
    if (!q) return;

    const marks = Number(q.marks) || 1;
    maxScore += marks;

    if (q.type && q.type !== "mcq") return;

    mcqTotal += 1;
    const studentAnswer = answers?.[displayIndex];
    if (studentAnswer && studentAnswer === q.correctAnswer) {
      mcqCorrect += 1;
      score += marks;
    } else if (
      studentAnswer &&
      exam.negativeMarking &&
      q.correctAnswer
    ) {
      score -= Number(exam.negativeMarkValue) || 0.25;
    }
  });

  if (score < 0) score = 0;

  return {
    score: Number(score.toFixed(2)),
    maxScore: Number(maxScore.toFixed(2)),
    mcqCorrect,
    mcqTotal,
  };
};
