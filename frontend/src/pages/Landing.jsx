import { useState } from "react";
import { Link } from "react-router-dom";
import {
  FiShield,
  FiCamera,
  FiBarChart2,
  FiLock,
  FiChevronDown,
  FiMoon,
  FiSun,
  FiArrowRight,
  FiCheck,
} from "react-icons/fi";
import { useTheme } from "../context/ThemeContext";
import Button from "../components/ui/Button";

const capabilities = [
  {
    icon: FiCamera,
    title: "Browser & Webcam Verification",
    desc: "Verifies a live webcam feed before attempt start, monitors track health (`webcam_lost`), tab visibility (`tab_switch`), and focus loss (`window_blur`), alongside client-side face/phone/gaze checks.",
  },
  {
    icon: FiShield,
    title: "Server-Authoritative Rule Engine",
    desc: "Violations are debounced atomically on the server (1.5 s window), logged with server timestamps, compared against configurable thresholds (1–10), and auto-submitted without trusting client state.",
  },
  {
    icon: FiLock,
    title: "Locked Attempt Lifecycle",
    desc: "Deterministic per-student question and option shuffling stored server-side, deadline enforcement with automatic timeout sweep, and immediate locking once submitted.",
  },
  {
    icon: FiBarChart2,
    title: "Candidate Timelines & CSV Export",
    desc: "Inspect per-candidate scores alongside ordered violation timelines, export RFC 4180 CSV reports with formula-injection protection, or download student scorecards.",
  },
];

const roles = [
  {
    title: "Students",
    points: [
      "View assigned exam windows and remaining attempts",
      "Mandatory camera readiness check prior to start",
      "Server-synchronized countdown timer & periodic autosave",
      "Transparent violation warnings, results, and personal logs",
    ],
  },
  {
    title: "Proctors",
    points: [
      "Create timed MCQ exams with configurable thresholds (1–10)",
      "Monitor active sessions, live webcam relays, and alerts",
      "Direct live chat support and session intervention controls",
      "Inspect violation timelines and download CSV reports",
    ],
  },
  {
    title: "Administrators",
    points: [
      "Approve pending student and proctor registrations",
      "Manage platform roles (Student, Proctor, Admin)",
      "Oversee all exams, recordings, and platform analytics",
      "Maintain account lifecycle and audit integrity",
    ],
  },
];

const faqs = [
  {
    q: "How are violation counts and auto-submissions enforced?",
    a: "Every violation event is verified, debounced (1.5 s atomic MongoDB update), logged with server time, and checked against the exam threshold on the backend. When violations exceed the threshold, the server grades stored answers and locks the attempt immediately.",
  },
  {
    q: "Are webcam frames stored in the database?",
    a: "No. Live webcam frames are relayed in memory over authenticated Socket.IO rooms only to the exam's authorized proctor and admins. Optional screen recording uses explicit user-gesture capture stored as ordered chunks.",
  },
  {
    q: "What happens if a student reloads or loses internet mid-exam?",
    a: "Active attempts resume seamlessly from server state with the original shuffled question order, server-computed deadline, saved answers, and cumulative violation count intact.",
  },
];

const Landing = () => {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              P
            </div>
            <span className="text-base font-semibold tracking-tight">ProctorAI</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <FiSun size={16} /> : <FiMoon size={16} />}
            </button>
            <Link
              to="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            >
              Sign in
            </Link>
            <Link to="/register">
              <Button size="md">Create account</Button>
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="border-b border-slate-200 bg-white px-4 py-16 sm:px-6 sm:py-24 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="mx-auto max-w-4xl text-center">
            <p className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
              Browser-Native Exam Monitoring & Integrity Platform
            </p>
            <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Reliable online examinations with server-enforced proctoring
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-slate-600 sm:text-lg dark:text-slate-400">
              Create timed MCQ assessments, monitor active candidates in real time,
              enforce strict server-side violation rules, and export auditable results.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/login">
                <Button size="lg" className="px-6 py-2.5">
                  Sign in to workspace <FiArrowRight size={16} />
                </Button>
              </Link>
              <Link to="/register">
                <Button variant="secondary" size="lg" className="px-6 py-2.5">
                  Register account
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* Core Architecture Capabilities */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight">
              Engineered for assessment integrity
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              All critical decisions — timing, shuffling, violation thresholds, and
              grading — execute strictly on the backend.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {capabilities.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-400">
                  <item.icon size={20} />
                </div>
                <h3 className="mt-4 text-base font-semibold">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Role Workflows */}
        <section className="border-y border-slate-200 bg-white px-4 py-16 sm:px-6 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="mx-auto max-w-6xl">
            <h2 className="text-2xl font-semibold tracking-tight mb-8">
              Dedicated role portals
            </h2>
            <div className="grid gap-6 md:grid-cols-3">
              {roles.map((r) => (
                <div
                  key={r.title}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 dark:border-slate-800 dark:bg-slate-900"
                >
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {r.title}
                  </h3>
                  <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                    {r.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <FiCheck className="mt-0.5 shrink-0 text-indigo-600 dark:text-indigo-400" size={15} />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <h2 className="text-xl font-semibold tracking-tight mb-6">
            Frequently asked questions
          </h2>
          <div className="space-y-3">
            {faqs.map((item) => (
              <FAQItem key={item.q} q={item.q} a={item.a} />
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        <p>© {new Date().getFullYear()} ProctorAI — AI Exam Proctoring Dashboard</p>
      </footer>
    </div>
  );
};

const FAQItem = ({ q, a }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-900 dark:text-slate-100"
      >
        <span>{q}</span>
        <FiChevronDown
          className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <p className="border-t border-slate-100 px-5 py-3.5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-400">
          {a}
        </p>
      )}
    </div>
  );
};

export default Landing;
