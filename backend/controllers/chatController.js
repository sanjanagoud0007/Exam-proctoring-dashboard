import ChatMessage from "../models/ChatMessageModel.js";
import Exam from "../models/ExamModel.js";
import { isStudent, isAssignedTo, ownsExam } from "../utils/access.js";

async function authorizeExamChat(user, examId) {
  const exam = await Exam.findById(examId);
  if (!exam) return { ok: false, status: 404, message: "Exam not found" };

  if (isStudent(user)) {
    if (!isAssignedTo(user, exam)) {
      return { ok: false, status: 403, message: "Exam not assigned to you" };
    }
    return { ok: true, exam };
  }

  if (!ownsExam(user, exam)) {
    return { ok: false, status: 403, message: "Access denied" };
  }
  return { ok: true, exam };
}

export const getChatMessages = async (req, res) => {
  try {
    const { examId } = req.params;
    const auth = await authorizeExamChat(req.user, examId);
    if (!auth.ok) {
      return res.status(auth.status).json({ message: auth.message });
    }

    const messages = await ChatMessage.find({ examId })
      .sort({ createdAt: 1 })
      .limit(200);
    res.json(messages);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const postChatMessage = async (req, res) => {
  try {
    const { examId } = req.params;
    const { message } = req.body;

    if (!message?.trim()) {
      return res.status(400).json({ message: "Message is required" });
    }

    const auth = await authorizeExamChat(req.user, examId);
    if (!auth.ok) {
      return res.status(auth.status).json({ message: auth.message });
    }

    const doc = await ChatMessage.create({
      examId,
      message: message.trim(),
      senderId: req.user._id,
      senderRole: req.user.role,
      senderName: req.user.name,
    });

    res.status(201).json(doc);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
