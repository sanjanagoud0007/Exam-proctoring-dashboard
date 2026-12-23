import { useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Lock, Mail, Moon, ShieldCheck, Sun } from "lucide-react";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import BrandLogo from "../components/BrandLogo";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";

export default function Login() {
  const { setUser } = useContext(AuthContext);
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error("Please enter your email and password.");
      return;
    }

    setLoading(true);
    try {
      const { data } = await API.post("/auth/login", {
        email: email.trim(),
        password,
      });
      localStorage.setItem("userInfo", JSON.stringify(data));
      setUser(data);
      toast.success(`Welcome back, ${data.name}!`);
      if (data.role === "admin") navigate("/admin");
      else if (data.role === "proctor") navigate("/proctor");
      else navigate("/dashboard");
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-900 lg:grid lg:grid-cols-12 dark:bg-[#080b12] dark:text-slate-100">
      {/* Editorial Brand Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-slate-200/80 bg-slate-900 p-10 text-white lg:col-span-5 lg:flex dark:border-slate-800/80 dark:bg-[#0b101b]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-20"
        />
        <div className="relative z-10 flex items-center justify-between">
          <Link to="/">
            <BrandLogo subtitle="Integrity Platform" />
          </Link>
        </div>

        <div className="relative z-10 my-auto max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Role-Verified Authentication
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight text-white">
            Sign in to your examination & proctoring workspace.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Every session is authenticated with a signed JWT and scoped strictly to your
            authorized Student, Proctor, or Administrator workspace.
          </p>

          <div className="space-y-3 pt-2">
            {[
              "Server-synchronized assessment countdowns",
              "Real-time camera & violation ledger telemetry",
              "Instant downloadable PDF scorecards & CSV audits",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5 text-xs text-slate-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          Browser-native AI Proctoring Platform
        </p>
      </aside>

      {/* Sign In Form Panel */}
      <main className="relative flex min-h-screen flex-col justify-between px-4 py-8 sm:px-8 lg:col-span-7">
        <div className="flex items-center justify-between">
          <Link to="/" className="lg:hidden">
            <BrandLogo />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-8">
          <div className="surface-card rounded-2xl p-7 sm:p-8 shadow-elevated">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome back
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Enter your credentials to access your dashboard.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <Input
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  placeholder="you@university.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Forgot password?
                  </Link>
                </div>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={loading}
                className="mt-2 w-full"
              >
                {loading ? "Authenticating..." : "Sign in"}
                {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </Button>
            </form>

            <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-slate-200/80 pt-5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <span>Need an account?</span>
              <Link
                to="/register"
                className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Create account
              </Link>
            </div>
          </div>
        </div>

        <div className="text-center text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            Protected by JWT authentication & role verification
          </span>
        </div>
      </main>
    </div>
  );
}
