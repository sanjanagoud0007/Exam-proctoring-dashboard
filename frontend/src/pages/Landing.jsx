import { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  FileCheck2,
  GraduationCap,
  Lock,
  Mic,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Terminal,
  Users,
  Video,
} from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import BrandLogo from "../components/BrandLogo";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";

const previewTabs = [
  {
    id: "student",
    label: "Student Workspace",
    icon: GraduationCap,
  },
  {
    id: "engine",
    label: "Violation Engine",
    icon: ShieldAlert,
  },
  {
    id: "proctor",
    label: "Proctor Command",
    icon: Eye,
  },
];

const rolePortals = [
  {
    role: "Student Desk",
    tag: "Focused & Transparent",
    icon: GraduationCap,
    accent: "indigo",
    description:
      "Distraction-free timed MCQ environment with deterministic question numbering, live autosave feedback, and transparent violation threshold visibility.",
    bullets: [
      "Pre-flight camera, mic & fullscreen readiness console",
      "Server-synchronized countdown timer & autosave",
      "Interactive question navigator with mark-for-review",
      "Instant scored scorecard & downloadable PDF report",
    ],
  },
  {
    role: "Proctor Command",
    tag: "Real-Time Telemetry",
    icon: Eye,
    accent: "emerald",
    description:
      "Observe live sessions via Socket.IO webcam snapshots, rule-engine alerts, and support chat — intervene instantly with warnings or forced termination.",
    bullets: [
      "Live candidate telemetry grid with violation meters",
      "One-click official proctor warning or session lock",
      "Two-way exam support chat & cohort assignment",
      "Session recording archive & audit timeline",
    ],
  },
  {
    role: "Admin Center",
    tag: "Full Governance",
    icon: Sliders,
    accent: "amber",
    description:
      "Approve proctors and candidates, author timed assessments with customizable thresholds (1–10), analyze completion metrics, and export CSV ledgers.",
    bullets: [
      "Role-based user approval, banning & account provisioning",
      "Question builder with randomized shuffling & negative marking",
      "Exam analytics with pass-rate distributions & histograms",
      "One-click sanitized CSV & report exports",
    ],
  },
];

const faqs = [
  {
    q: "Do students need to install browser extensions or native desktop spyware?",
    a: "No. ProctorAI runs entirely inside modern browsers using WebRTC camera/microphone access, TensorFlow.js / BlazeFace / COCO-SSD vision models loaded lazily during active exams, and standard fullscreen and focus APIs.",
  },
  {
    q: "What stops a student from tampering with timers or violation counts locally?",
    a: "The client acts strictly as a sensor. Every deadline, question sequence, answer grade, violation increment, threshold comparison (1–10), and automatic lock decision is computed and persisted exclusively by the Express server.",
  },
  {
    q: "How do proctors intervene if suspicious activity occurs mid-exam?",
    a: "From Live Command, proctors receive instant Socket.IO alerts and frame snapshots. They can dispatch an authoritative official warning notice directly onto the student's screen or terminate and lock the attempt immediately.",
  },
  {
    q: "How are new student and proctor accounts authorized?",
    a: "Newly registered accounts wait in a verified approval queue until an administrator (or proctor for students) approves access, keeping unauthorized actors out of live assessment rooms.",
  },
];

export default function Landing() {
  const { user } = useContext(AuthContext);
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState("student");
  const [openFaq, setOpenFaq] = useState(0);

  const dashboardPath =
    user?.role === "admin"
      ? "/admin"
      : user?.role === "proctor"
        ? "/proctor"
        : "/dashboard";

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-900 dark:bg-[#080b12] dark:text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-grid-pattern opacity-60 dark:opacity-35"
      />

      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#080b12]/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="focus:outline-none">
            <BrandLogo subtitle="Integrity Platform" />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex dark:text-slate-300">
            <a href="#architecture" className="transition hover:text-indigo-600 dark:hover:text-indigo-400">
              Architecture
            </a>
            <a href="#portals" className="transition hover:text-indigo-600 dark:hover:text-indigo-400">
              Role Portals
            </a>
            <a href="#faq" className="transition hover:text-indigo-600 dark:hover:text-indigo-400">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {user ? (
              <Link to={dashboardPath}>
                <Button variant="primary" size="sm">
                  Open Workspace
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login" className="hidden sm:inline-flex">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm">
                    Get started
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative mx-auto max-w-7xl px-4 pb-20 pt-14 sm:px-6 lg:px-8 lg:pt-20">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/90 bg-indigo-50/90 px-3.5 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/12 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Server-Authoritative Exam Proctoring
            </div>

            <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08] dark:text-white">
              Online exam integrity, engineered for{" "}
              <span className="text-indigo-600 dark:text-indigo-400">
                zero-trust clarity
              </span>
              .
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              Run timed evaluations with browser-native AI computer vision, focus lockdown,
              real-time Socket.IO proctor command, and an authoritative backend threshold
              engine — without heavyweight downloads or opaque scoring.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              {user ? (
                <Link to={dashboardPath}>
                  <Button variant="primary" size="lg">
                    Continue to Dashboard
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/register">
                    <Button variant="primary" size="lg">
                      Create Account
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="secondary" size="lg">
                      Sign in to Portal
                    </Button>
                  </Link>
                </>
              )}
              <a
                href="#architecture"
                className="inline-flex items-center gap-1.5 px-2 text-sm font-semibold text-slate-600 transition hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
              >
                Explore architecture
              </a>
            </div>

            <div className="mt-9 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-6 sm:grid-cols-3 dark:border-slate-800/80">
              <div className="flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>Browser-native TensorFlow vision</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>Server-locked timers & grades</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>Instant Socket.IO intervention</span>
              </div>
            </div>
          </motion.div>

          {/* Interactive Product Preview */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="lg:col-span-6"
          >
            <div className="surface-card overflow-hidden rounded-2xl shadow-elevated">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/90">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Interactive Product Preview
                  </span>
                </div>
                <Badge variant="info">Simulated Telemetry</Badge>
              </div>

              {/* Switcher Tabs */}
              <div className="flex border-b border-slate-200/80 bg-white px-3 pt-2 dark:border-slate-800 dark:bg-slate-950/60">
                {previewTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-colors ${
                        active
                          ? "text-indigo-600 dark:text-indigo-400"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tab.label}</span>
                      {active && (
                        <motion.span
                          layoutId="landing-preview-tab"
                          className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Preview Body */}
              <div className="min-h-[320px] p-5 bg-white dark:bg-[#0d1320]">
                <AnimatePresence mode="wait">
                  {activeTab === "student" && (
                    <motion.div
                      key="student"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                        <div className="flex items-center gap-2">
                          <Badge variant="live">Proctored</Badge>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            CS301 • Distributed Systems
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs font-bold text-indigo-600 tabular-nums dark:text-indigo-400">
                            38:42 left
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="h-2 w-4 rounded-full bg-amber-500" />
                            <span className="h-2 w-4 rounded-full bg-slate-200 dark:bg-slate-700" />
                            <span className="h-2 w-4 rounded-full bg-slate-200 dark:bg-slate-700" />
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                            Question 4 of 20
                          </span>
                          <span>Autosaved to server</span>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                          Which consensus property ensures no two non-faulty nodes decide on different values?
                        </p>
                        <div className="mt-3 space-y-2">
                          {[
                            "A. Liveness",
                            "B. Agreement (Safety)",
                            "C. Eventual Consistency",
                          ].map((opt, i) => (
                            <div
                              key={opt}
                              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium ${
                                i === 1
                                  ? "border-indigo-500 bg-indigo-50/80 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200"
                                  : "border-slate-200/80 text-slate-600 dark:border-slate-800 dark:text-slate-300"
                              }`}
                            >
                              <span>{opt}</span>
                              {i === 1 && <CheckCircle2 className="h-3.5 w-3.5" />}
                            </div>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === "engine" && (
                    <motion.div
                      key="engine"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-3.5"
                    >
                      <div className="flex items-center justify-between rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 dark:border-amber-500/25 dark:bg-amber-500/10">
                        <div className="flex items-center gap-2.5">
                          <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              Server Violation Ledger
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              Authoritative count: 2 / 3 before auto-submit
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-300">
                          T = 3
                        </span>
                      </div>

                      <div className="space-y-2">
                        {[
                          {
                            event: "tab_switch",
                            detail: "Browser focus lost for 2.4s",
                            severity: "Warning",
                            time: "14:08:11",
                          },
                          {
                            event: "multiple_faces",
                            detail: "2 faces detected in camera frame",
                            severity: "High",
                            time: "14:11:42",
                          },
                          {
                            event: "proctor_notice",
                            detail: "Proctor dispatched official notice",
                            severity: "Notice",
                            time: "14:12:05",
                          },
                        ].map((row) => (
                          <div
                            key={row.event}
                            className="flex items-center justify-between rounded-xl border border-slate-200/80 px-3.5 py-2.5 text-xs dark:border-slate-800"
                          >
                            <div>
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                                {row.event}
                              </span>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {row.detail}
                              </p>
                            </div>
                            <div className="text-right">
                              <Badge
                                variant={
                                  row.severity === "High"
                                    ? "danger"
                                    : row.severity === "Warning"
                                      ? "warning"
                                      : "info"
                                }
                              >
                                {row.severity}
                              </Badge>
                              <p className="mt-1 font-mono text-[10px] text-slate-400">
                                {row.time}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {activeTab === "proctor" && (
                    <motion.div
                      key="proctor"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {[
                          {
                            name: "Aarav Sharma",
                            status: "Clean Feed",
                            badge: "live",
                            count: "0 / 3",
                            pct: 0,
                          },
                          {
                            name: "Meera Nair",
                            status: "Review Flagged",
                            badge: "warning",
                            count: "2 / 3",
                            pct: 67,
                          },
                        ].map((cand) => (
                          <div
                            key={cand.name}
                            className="rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-800"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {cand.name}
                              </span>
                              <Badge variant={cand.badge}>{cand.status}</Badge>
                            </div>
                            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <span>Violations</span>
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                {cand.count}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  cand.pct > 50 ? "bg-amber-500" : "bg-emerald-500"
                                }`}
                                style={{ width: `${Math.max(10, cand.pct)}%` }}
                              />
                            </div>
                            <div className="mt-3 flex gap-2">
                              <span className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">
                                Warn
                              </span>
                              <span className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                                End Session
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Socket.IO channels broadcast frame previews and intervention commands directly to individual exam sessions.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Bento Architecture Grid */}
      <section
        id="architecture"
        className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Platform Architecture
          </span>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Engineered to separate sensing from enforcement.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Client detectors stream signals, while the Express + MongoDB backend maintains
            complete authority over deadlines, question ordering, violation thresholds, and locking.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-6">
          <div className="surface-card md:col-span-3 rounded-2xl p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <Camera className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
              Multi-Signal Browser Telemetry
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Detects missing faces, multiple faces, gaze deviation, mobile phones, ambient
              speech bursts, tab switching, fullscreen exits, and clipboard blocks inside
              standard web APIs.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {["BlazeFace", "COCO-SSD", "Audio RMS", "Lockdown"].map((tag) => (
                <span
                  key={tag}
                  className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="surface-card md:col-span-3 rounded-2xl p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <Lock className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
              Configurable Violation Threshold (T = 1..10)
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Every violation is validated and incremented on the server. When a student reaches
              the exam threshold T, the backend freezes edits, grades answers, and emits a lock event.
            </p>
            <div className="mt-4 grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((step) => (
                <div
                  key={step}
                  className={`h-2 rounded-full ${
                    step <= 3 ? "bg-amber-500" : "bg-slate-200 dark:bg-slate-800"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="surface-card md:col-span-2 rounded-2xl p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <Clock className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
              Server-Computed Deadlines
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Reconnect resilience: reloading the tab restores remaining server time and saved answers seamlessly.
            </p>
          </div>

          <div className="surface-card md:col-span-2 rounded-2xl p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
              <Video className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
              Chunked Evidence Replay
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              WebM camera chunks upload reliably during the session for post-exam review by authorized staff.
            </p>
          </div>

          <div className="surface-card md:col-span-2 rounded-2xl p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
              CSV & PDF Reporting
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Injection-safe CSV score sheets, scorecards, and per-question item analytics ready for academic audits.
            </p>
          </div>
        </div>
      </section>

      {/* Role Portals Section */}
      <section
        id="portals"
        className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Three Purpose-Built Workspaces
          </span>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Tailored workflows for every role in the examination lifecycle.
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {rolePortals.map((portal) => {
            const Icon = portal.icon;
            return (
              <div
                key={portal.role}
                className="surface-card flex flex-col rounded-2xl p-6 transition hover:-translate-y-0.5 hover:shadow-card-hover"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/12 dark:text-indigo-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <Badge variant="neutral">{portal.tag}</Badge>
                </div>

                <h3 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
                  {portal.role}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {portal.description}
                </p>

                <ul className="mt-5 flex-1 space-y-2.5 border-t border-slate-200/80 pt-5 dark:border-slate-800/80">
                  {portal.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ Section */}
      <section
        id="faq"
        className="relative mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Frequently Asked Questions
          </span>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Technical architecture & operational details
          </h2>
        </div>

        <div className="mt-9 space-y-3">
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="surface-card overflow-hidden rounded-2xl">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="font-display text-sm font-bold text-slate-900 sm:text-base dark:text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-indigo-600 dark:text-indigo-400" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <p className="border-t border-slate-200/70 px-5 pb-4 pt-3 text-sm leading-relaxed text-slate-600 dark:border-slate-800/80 dark:text-slate-300">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* CTA Banner */}
      <section className="relative mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:px-8">
        <div className="surface-card overflow-hidden rounded-3xl p-8 sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
                Ready to run an integrity-verified examination?
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Sign in to launch your scheduled exam, monitor active cohorts, or publish new assessments.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to={user ? dashboardPath : "/register"}>
                <Button variant="primary" size="lg">
                  {user ? "Go to Workspace" : "Create Free Account"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              {!user && (
                <Link to="/login">
                  <Button variant="secondary" size="lg">
                    Sign in
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative border-t border-slate-200/80 bg-white/75 py-10 dark:border-slate-800/80 dark:bg-slate-950/75">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <BrandLogo compact subtitle="Browser-Native Exam Proctoring" />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              React • Express • MongoDB • Socket.IO • TensorFlow.js
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-600 dark:text-slate-400">
            <Link to="/login" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Register
            </Link>
            <Link to="/forgot-password" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Password Reset
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
