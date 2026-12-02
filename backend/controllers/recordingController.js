import ScreenRecording from "../models/ScreenRecordingModel.js";
import ScreenRecordingChunk from "../models/ScreenRecordingChunkModel.js";
import Exam from "../models/ExamModel.js";
import { isAssignedTo, isStudent, ownsExam } from "../utils/access.js";

const MAX_CHUNKS = 360;            // Up to 60 min of 10 s chunks without 16 MB doc limit
const MAX_CHUNK_BYTES = 2_000_000; // 2 MB base64 safety limit per chunk

export const saveRecordingChunk = async (req, res) => {
  try {
    if (!isStudent(req.user)) {
      return res.status(403).json({ message: "Only students may upload recordings" });
    }

    const { examId, chunk, seq, mimeType, durationMs } = req.body;
    if (!examId) {
      return res.status(400).json({ message: "examId is required" });
    }

    const exam = await Exam.findById(examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }
    if (!isAssignedTo(req.user, exam)) {
      return res.status(403).json({ message: "Exam not assigned to you" });
    }

    if (chunk && Buffer.byteLength(chunk, "utf8") > MAX_CHUNK_BYTES) {
      return res.status(413).json({
        message: "Chunk too large (max 2 MB). Recording continues.",
        skipped: true,
      });
    }

    let recording = await ScreenRecording.findOne({
      studentId: req.user._id,
      examId,
    });

    if (!recording) {
      recording = await ScreenRecording.create({
        studentId: req.user._id,
        examId,
        chunkCount: 0,
        mimeType: mimeType || "video/webm",
        durationMs,
      });
    }

    if (chunk) {
      const existingCount = await ScreenRecordingChunk.countDocuments({
        recordingId: recording._id,
      });

      if (existingCount >= MAX_CHUNKS) {
        return res.json({
          ok: true,
          skipped: true,
          chunkCount: existingCount,
          message: "Max chunks reached — recording truncated",
        });
      }

      const nextSeq = Number.isInteger(Number(seq)) ? Number(seq) : existingCount;

      await ScreenRecordingChunk.findOneAndUpdate(
        { recordingId: recording._id, seq: nextSeq },
        { $set: { data: chunk } },
        { upsert: true }
      );

      const total = Math.max(existingCount + 1, nextSeq + 1);
      await ScreenRecording.updateOne(
        { _id: recording._id },
        {
          $set: {
            chunkCount: total,
            ...(durationMs ? { durationMs } : {}),
            ...(mimeType ? { mimeType } : {}),
          },
        }
      );

      return res.json({ ok: true, chunkCount: total });
    }

    res.json({ ok: true, chunkCount: recording.chunkCount || 0 });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getRecordings = async (req, res) => {
  try {
    const { examId, studentId } = req.query;
    const filter = {};
    if (examId) filter.examId = examId;
    if (studentId) filter.studentId = studentId;

    // Proctors only see recordings for exams they own; admins see all
    if (req.user.role === "proctor") {
      const myExams = await Exam.find({ createdBy: req.user._id }, "_id").lean();
      const myExamIds = myExams.map((e) => e._id.toString());

      if (examId && !myExamIds.includes(examId)) {
        return res.status(403).json({ message: "Access denied" });
      }

      if (!examId) {
        filter.examId = { $in: myExamIds };
      }
    }

    const recordings = await ScreenRecording.find(filter)
      .populate("studentId", "name email")
      .populate("examId", "title")
      .select("-chunks")
      .sort({ createdAt: -1 });

    res.json(recordings);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getRecordingById = async (req, res) => {
  try {
    const recording = await ScreenRecording.findById(req.params.id)
      .populate("studentId", "name email")
      .populate("examId", "title");

    if (!recording) {
      return res.status(404).json({ message: "Recording not found" });
    }

    const examRefId = recording.examId?._id || recording.examId;
    const exam = await Exam.findById(examRefId);
    if (!exam || !ownsExam(req.user, exam)) {
      return res.status(403).json({ message: "Access denied" });
    }

    const chunkDocs = await ScreenRecordingChunk.find({
      recordingId: recording._id,
    })
      .sort({ seq: 1 })
      .select("data")
      .lean();

    const chunks =
      chunkDocs.length > 0
        ? chunkDocs.map((c) => c.data)
        : recording.chunks || [];

    const payload = recording.toObject();
    payload.chunks = chunks;
    payload.chunkCount = chunks.length;

    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
