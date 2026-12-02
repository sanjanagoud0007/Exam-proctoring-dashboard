import mongoose from "mongoose";

const screenRecordingChunkSchema = mongoose.Schema(
  {
    recordingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ScreenRecording",
      required: true,
      index: true,
    },
    seq: {
      type: Number,
      required: true,
    },
    data: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

screenRecordingChunkSchema.index({ recordingId: 1, seq: 1 }, { unique: true });

export default mongoose.model(
  "ScreenRecordingChunk",
  screenRecordingChunkSchema
);
