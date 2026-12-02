/**
 * One-time migration script for existing Attempt documents (Module 3).
 *
 * Usage:
 *   cd backend
 *   node scripts/migrate-attempts-status.js
 *
 * Sets `status` ("submitted" or "auto_submitted"), normalizes legacy
 * `submitReason: "violations"` -> "auto_violation", backfills `submittedAt`
 * and `startedAt`, and populates `maxScore` where missing.
 */
import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import Attempt from "../models/AttemptModel.js";
import Exam from "../models/ExamModel.js";

async function run() {
  await connectDB();

  const attempts = await Attempt.find({
    $or: [
      { status: { $exists: false } },
      { submittedAt: { $exists: false } },
      { submitReason: "violations" },
    ],
  }).lean();

  let updatedCount = 0;

  for (const a of attempts) {
    const isAuto =
      a.submitReason === "violations" || a.submitReason === "auto_violation";
    const status = a.status || (isAuto ? "auto_submitted" : "submitted");
    const submitReason =
      a.submitReason === "violations"
        ? "auto_violation"
        : a.submitReason || "manual";
    const submittedAt = a.submittedAt || a.endTime || a.updatedAt || new Date();
    const startedAt = a.startedAt || a.startTime || a.createdAt || submittedAt;

    let maxScore = a.maxScore;
    if (!maxScore) {
      const exam = await Exam.findById(a.examId, "questions").lean();
      if (exam?.questions?.length) {
        maxScore = exam.questions.reduce(
          (sum, q) => sum + (Number(q.marks) || 1),
          0
        );
      }
    }

    await Attempt.updateOne(
      { _id: a._id },
      {
        $set: {
          status,
          submitReason,
          submittedAt,
          startedAt,
          ...(maxScore !== undefined ? { maxScore } : {}),
        },
      }
    );
    updatedCount += 1;
  }

  console.log(`Migrated ${updatedCount} attempt document(s).`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
