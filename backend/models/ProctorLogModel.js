import mongoose from "mongoose";

const proctorLogSchema = mongoose.Schema(
  {
    attemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Attempt",
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    examId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Exam",
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    eventType: {
      type: String,
      required: true,
    },
    description: String,
    score: { type: Number, default: 0 },
    source: {
      type: String,
      enum: ["client", "server"],
      default: "client",
    },
  },
  {
    timestamps: true,
  }
);

proctorLogSchema.index({ examId: 1, timestamp: -1 });
proctorLogSchema.index({ attemptId: 1, timestamp: 1 });
proctorLogSchema.index({ studentId: 1 });

const ProctorLog = mongoose.model("ProctorLog", proctorLogSchema);
export default ProctorLog;
