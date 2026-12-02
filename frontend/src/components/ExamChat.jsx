import { useEffect, useState, useRef } from "react";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import { useToast } from "../context/ToastContext";
import Button from "./ui/Button";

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
      await API.post(`/chat/${examId}`, { message: trimmed });
      setText("");
      if (socket?.connected) {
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
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Live support chat
        </h3>
        <span className="text-[11px] font-medium text-slate-500">
          {socket?.connected ? "Connected" : "Offline"}
        </span>
      </div>

      <div className="h-44 overflow-y-auto space-y-2 mb-3 pr-1 text-sm">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">
            No messages yet.
          </p>
        ) : (
          messages.map((m, i) => (
            <div
              key={m._id || m.clientMsgId || i}
              className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
            >
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                {m.senderName}
                {m.senderRole && m.senderRole !== "student"
                  ? ` (${m.senderRole})`
                  : ""}
                :
              </span>{" "}
              <span>{m.message}</span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={send} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          placeholder={
            user?.role === "student" ? "Message proctor…" : "Message candidates…"
          }
        />
        <Button type="submit" size="sm" disabled={sending || !text.trim()}>
          Send
        </Button>
      </form>
    </div>
  );
};

export default ExamChat;
