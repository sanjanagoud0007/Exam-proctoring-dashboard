import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Eye,
  GraduationCap,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import API from "../services/api";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import BrandLogo from "../components/BrandLogo";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";

export default function Register() {
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("student");
  const [loading, setLoading] = useState(false);

  const checks = useMemo(
    () => [
      { label: "At least 8 characters", ok: password.length >= 8 },
      { label: "Uppercase & lowercase letters", ok: /[A-Z]/.test(password) && /[a-z]/.test(password) },
      { label: "At least one number", ok: /\d/.test(password) },
    ],
    [password]
  );

  const strengthScore = checks.filter((c) => c.ok).length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      toast.error("Please fill in all required fields.");
      return;
    }

    setLoading(true);
    try {
      const { data } = await API.post("/auth/register", {
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      });
      toast.success(
        data?.message || "Account created! Awaiting administrator approval before sign-in."
      );
      navigate("/login");
    } catch (err) {
      toast.error(err.response?.data?.message || "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-900 lg:grid lg:grid-cols-12 dark:bg-[#080b12] dark:text-slate-100">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-slate-200/80 bg-slate-900 p-10 text-white lg:col-span-5 lg:flex dark:border-slate-800/80 dark:bg-[#0b101b]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-20"
        />
        <div className="relative z-10">
          <Link to="/">
            <BrandLogo subtitle="Integrity Platform" />
          </Link>
        </div>

        <div className="relative z-10 my-auto max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified Onboarding Queue
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight text-white">
            Create your Student or Proctor account.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            All new accounts enter a fast administrator review queue to prevent unauthorized
            access to live examinations and monitoring telemetry.
          </p>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          Select Student or Proctor role on registration
        </p>
      </aside>

      <main className="relative flex min-h-screen flex-col justify-between px-4 py-8 sm:px-8 lg:col-span-7">
        <div className="flex items-center justify-between">
          <Link to="/" className="lg:hidden">
            <BrandLogo />
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-6">
          <div className="surface-card rounded-2xl p-7 sm:p-8 shadow-elevated">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Create your account
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Choose your portal role and complete your profile.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {/* Role Selector */}
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Account Role
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: "student", label: "Student", desc: "Take assigned exams", icon: GraduationCap },
                    { id: "proctor", label: "Proctor", desc: "Monitor & author exams", icon: Eye },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = role === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRole(opt.id)}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/20 dark:border-indigo-400 dark:bg-indigo-500/12"
                            : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                        }`}
                      >
                        <Icon
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            active
                              ? "text-indigo-600 dark:text-indigo-400"
                              : "text-slate-400"
                          }`}
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {opt.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {opt.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Input
                label="Full name"
                type="text"
                autoComplete="name"
                placeholder="Sanjay Kumar"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />

              <Input
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="you@university.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <div>
                <Input
                  label="Password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Create a strong password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />

                {/* Strength meter */}
                <div className="mt-2.5 space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 2, 3].map((level) => (
                      <div
                        key={level}
                        className={`h-1.5 rounded-full transition-colors ${
                          strengthScore >= level
                            ? strengthScore === 3
                              ? "bg-emerald-500"
                              : strengthScore === 2
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            : "bg-slate-200 dark:bg-slate-800"
                        }`}
                      />
                    ))}
                  </div>
                  <div className="space-y-1">
                    {checks.map((c) => (
                      <div
                        key={c.label}
                        className={`flex items-center gap-1.5 text-[11px] ${
                          c.ok
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <Check className={`h-3 w-3 ${c.ok ? "opacity-100" : "opacity-35"}`} />
                        <span>{c.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={loading}
                className="w-full"
              >
                {loading ? "Creating account..." : "Create Account"}
                {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </Button>
            </form>

            <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-slate-200/80 pt-5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <span>Already registered?</span>
              <Link
                to="/login"
                className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>

        <div className="text-center text-xs text-slate-400">
          Approval is managed by your institution administrator
        </div>
      </main>
    </div>
  );
}
