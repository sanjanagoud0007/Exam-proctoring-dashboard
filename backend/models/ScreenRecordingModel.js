import mongoose from "mongoose";

const screenRecordingSchema = mongoose.Schema(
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
    // Legacy inline chunks kept optional for backward compatibility with older docs
    chunks: [String],
    chunkCount: { type: Number, default: 0 },
    mimeType: { type: String, default: "video/webm" },
    durationMs: Number,
  },
  { timestamps: true }
);

screenRecordingSchema.index({ studentId: 1, examId: 1 });

export default mongoose.model("ScreenRecording", screenRecordingSchema);
