import mongoose from "mongoose";

const attemptSchema = mongoose.Schema(
  {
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

    status: {
      type: String,
      enum: ["active", "submitted", "auto_submitted"],
      default: "active",
      index: true,
    },

    answers: [String],

    score: {
      type: Number,
      default: 0,
    },

    maxScore: {
      type: Number,
      default: 0,
    },

    violationCount: {
      type: Number,
      default: 0,
    },

    lastViolationAt: Date,

    startedAt: {
      type: Date,
      default: Date.now,
    },

    submittedAt: Date,

    deadlineAt: Date,

    // Legacy alias timestamps kept for backward compatibility
    startTime: {
      type: Date,
      default: Date.now,
    },

    endTime: Date,

    cheatingScore: { type: Number, default: 0 },
    riskLevel: {
      type: String,
      enum: ["Low Risk", "Medium Risk", "High Risk"],
      default: "Low Risk",
    },
    submitReason: {
      type: String,
      enum: ["manual", "timeout", "auto_violation"],
    },
    questionOrder: [Number],
    optionOrders: [[Number]],
    timePerQuestion: mongoose.Schema.Types.Mixed,
    durationSeconds: Number,
    attendanceVerified: { type: Boolean, default: false },
  },
  {
    timestamps: true,
  }
);

attemptSchema.index({ studentId: 1, examId: 1 }, { unique: true });
attemptSchema.index({ examId: 1, status: 1 });
attemptSchema.index({ status: 1, deadlineAt: 1 });

const Attempt = mongoose.model("Attempt", attemptSchema);

export default Attempt;
