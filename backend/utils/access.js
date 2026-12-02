/**
 * Access-control helpers.
 * All functions are pure — no DB calls — so they can be used in middleware and controllers.
 */

// ── Role predicates ───────────────────────────────────────────────────────────

export const isAdmin = (user) => user?.role === "admin";
export const isProctor = (user) => user?.role === "proctor";
export const isStudent = (user) => user?.role === "student";

// ── Exam ownership / assignment ───────────────────────────────────────────────

/**
 * True if the user is admin OR created the exam.
 */
export const ownsExam = (user, exam) =>
  isAdmin(user) ||
  exam?.createdBy?.toString() === user?._id?.toString();

/**
 * True if the exam has the user in its assignedStudents array.
 */
export const isAssignedTo = (user, exam) =>
  exam?.assignedStudents?.some(
    (item) => (item?._id || item)?.toString() === user?._id?.toString()
  ) ?? false;

// ── Query scope filters ───────────────────────────────────────────────────────

/**
 * Returns a Mongoose filter that scopes the exam list to what the user may see.
 *   admin   → {} (all exams)
 *   proctor → only exams they created
 *   student → only exams assigned to them
 */
export const examScopeFilter = (user) => {
  if (isAdmin(user)) return {};
  if (isProctor(user)) return { createdBy: user._id };
  // student
  return { assignedStudents: user._id };
};

/**
 * Returns the set of exam ObjectIds the user manages (for scoping sub-queries).
 * Returns null for admins (meaning: no restriction — match all).
 * @returns {import("mongoose").Types.ObjectId[] | null}
 */
export const managedExamIds = async (user, Exam) => {
  if (isAdmin(user)) return null;
  const exams = await Exam.find({ createdBy: user._id }, "_id").lean();
  return exams.map((e) => e._id);
};

// ── Data sanitisation ─────────────────────────────────────────────────────────

/**
 * Remove sensitive fields from an exam document before sending to a student.
 * Strips correctAnswer from every question and removes assignedStudents.
 */
export const toStudentExam = (exam) => {
  // Support both plain objects and Mongoose documents
  const obj = typeof exam.toObject === "function" ? exam.toObject() : { ...exam };

  if (Array.isArray(obj.questions)) {
    obj.questions = obj.questions.map((q) => {
      // eslint-disable-next-line no-unused-vars
      const { correctAnswer, ...safeQ } = q;
      return safeQ;
    });
  }

  delete obj.assignedStudents;
  return obj;
};
