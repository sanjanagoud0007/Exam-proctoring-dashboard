import ScreenRecording from "../models/ScreenRecordingModel.js";
import Exam from "../models/ExamModel.js";
import { isAssignedTo, isStudent, ownsExam } from "../utils/access.js";

const MAX_CHUNKS = 100;           // ~16 min of 10s chunks
const MAX_CHUNK_BYTES = 2_000_000; // 2MB base64 safety limit

export const saveRecordingChunk = async (req, res) => {
  try {
    if (!isStudent(req.user)) {
      return res.status(403).json({ message: "Only students may upload recordings" });
    }

    const { examId, chunk, mimeType, durationMs } = req.body;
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
        chunks: chunk ? [chunk] : [],
        mimeType,
        durationMs,
      });
    } else if (chunk) {
      if (recording.chunks.length >= MAX_CHUNKS) {
        console.warn(
          `Recording chunk limit (${MAX_CHUNKS}) reached for student ${req.user._id} exam ${examId}`
        );
        return res.json({
          ok: true,
          skipped: true,
          chunkCount: recording.chunks.length,
          message: "Max chunks reached — recording truncated",
        });
      }
      recording.chunks.push(chunk);
      if (durationMs) recording.durationMs = durationMs;
      await recording.save();
    }

    res.json({ ok: true, chunkCount: recording.chunks.length });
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

    // Proctors may only view recordings from their own exams
    const examRefId = recording.examId?._id || recording.examId;
    const exam = await Exam.findById(examRefId);
    if (!exam || !ownsExam(req.user, exam)) {
      return res.status(403).json({ message: "Access denied" });
    }

    res.json(recording);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
