import { useEffect, useState, useRef } from "react";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import { useToast } from "../context/ToastContext";

const ExamChat = ({ examId, socket, user }) => {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!examId) return;
    API.get(`/chat/${examId}`)
      .then(({ data }) => setMessages(Array.isArray(data) ? data : []))
      .catch(() => setMessages([]));
  }, [examId]);

  useEffect(() => {
    if (!socket || !examId) return;

    const joinChat = () => {
      socket.emit("joinExamChat", { examId });
    };

    if (socket.connected) joinChat();
    socket.on("connect", joinChat);

    const handler = (msg) => {
      if (msg.examId && msg.examId !== examId) return;
      setMessages((prev) => {
        if (
          msg._id &&
          prev.some((existing) => existing._id && existing._id === msg._id)
        ) {
          return prev;
        }
        if (
          msg.clientMsgId &&
          prev.some(
            (existing) =>
              existing.clientMsgId && existing.clientMsgId === msg.clientMsgId
          )
        ) {
          return prev;
        }
        return [...prev, msg];
      });
    };

    socket.on("examChat", handler);
    return () => {
      socket.off("connect", joinChat);
      socket.off("examChat", handler);
    };
  }, [socket, examId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !examId || sending) return;

    setSending(true);
    const clientMsgId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      // Persist first so DB is authoritative
      await API.post(`/chat/${examId}`, { message: trimmed });
      setText("");
      if (socket?.connected) {
        // Server broadcasts once to everyone in exam-chat-<examId> (including sender)
        socket.emit("examChat", {
          examId,
          message: trimmed,
          clientMsgId,
        });
      } else {
        setMessages((prev) => [
          ...prev,
          {
            clientMsgId,
            examId,
            message: trimmed,
            senderName: user?.name,
            senderRole: user?.role,
            createdAt: new Date().toISOString(),
          },
        ]);
      }
    } catch (err) {
      toast(getApiErrorMessage(err, "Failed to send message"), "error");
    }
    setSending(false);
  };

  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-900/80 p-4">
      <h3 className="font-semibold text-cyan-400 mb-2">Live support</h3>
      <div className="h-40 overflow-y-auto text-sm space-y-2 mb-2">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-500">No messages yet.</p>
        ) : (
          messages.map((m, i) => (
            <div key={m._id || m.clientMsgId || i} className="text-slate-300">
              <span className="text-cyan-500 font-medium">
                {m.senderName}
                {m.senderRole && m.senderRole !== "student"
                  ? ` (${m.senderRole})`
                  : ""}
                :
              </span>{" "}
              {m.message}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
      <form onSubmit={send} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 rounded-lg bg-slate-800 border border-slate-600 px-3 py-2 text-sm text-white"
          placeholder={
            user?.role === "student" ? "Message proctor…" : "Message candidates…"
          }
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="rounded-lg bg-cyan-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
};

export default ExamChat;
