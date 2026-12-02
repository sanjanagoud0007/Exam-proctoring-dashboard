import { useState, useContext } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiLock, FiShield } from "react-icons/fi";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { setUser } = useContext(AuthContext);
  const { toast } = useToast();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError("Email and password are required.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await API.post("/auth/login", {
        email: trimmedEmail,
        password,
      });
      localStorage.setItem("userInfo", JSON.stringify(data));
      setUser(data);
      toast(`Signed in as ${data.name}`, "success");
      if (data.role === "admin") navigate("/admin");
      else if (data.role === "proctor") navigate("/proctor");
      else navigate("/dashboard");
    } catch (err) {
      const msg = err.response?.data?.message || "Invalid email or password";
      setError(msg);
      toast(msg, "error");
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      <div className="hidden lg:flex lg:w-5/12 flex-col justify-between border-r border-slate-200 bg-white p-12 dark:border-slate-800 dark:bg-slate-900">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
            P
          </div>
          <span className="text-base font-semibold text-slate-900 dark:text-white">
            ProctorAI
          </span>
        </Link>

        <div className="max-w-md">
          <div className="mb-4 inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
            <FiShield size={14} /> Server-Verified Assessments
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Sign in to your examination workspace
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Access assigned tests, proctor live examination sessions, or manage
            platform users and analytics based on your account role.
          </p>
        </div>

        <p className="text-xs text-slate-500">
          JWT-authenticated REST & Socket.IO sessions.
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        <form
          onSubmit={submit}
          className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-6 lg:hidden">
            <Link to="/" className="text-base font-semibold text-indigo-600 dark:text-indigo-400">
              ProctorAI
            </Link>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            Sign in
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 mb-6">
            Enter your account credentials to continue.
          </p>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="you@university.edu"
            />
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              minLength={8}
            />
          </div>

          <div className="mt-2 flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            disabled={loading}
            icon={FiLock}
            className="mt-6 w-full py-2.5"
          >
            {loading ? "Signing in…" : "Sign in"}
          </Button>

          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Don&apos;t have an account?{" "}
            <Link to="/register" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              Create account
            </Link>
          </p>
          <Link
            to="/"
            className="mt-3 block text-center text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
          >
            ← Back to overview
          </Link>
        </form>
      </div>
    </div>
  );
};

export default Login;
