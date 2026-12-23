import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Mail, Moon, Sun } from "lucide-react";
import API from "../services/api";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import BrandLogo from "../components/BrandLogo";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";

const stepLabels = ["Request OTP", "Verify Code", "New Password"];

export default function ForgotPassword() {
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Please enter your account email.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await API.post("/auth/forgot-password", {
        email: email.trim(),
      });
      toast.success(data?.message || "Verification code sent to your email.");
      setStep(2);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not send verification code.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otp.trim()) {
      toast.error("Enter the 6-digit OTP sent to your email.");
      return;
    }
    setLoading(true);
    try {
      await API.post("/auth/verify-otp", {
        email: email.trim(),
        otp: otp.trim(),
      });
      toast.success("OTP verified! Set your new password.");
      setStep(3);
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid or expired verification code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      await API.post("/auth/reset-password", {
        email: email.trim(),
        otp: otp.trim(),
        newPassword,
      });
      toast.success("Password updated! You can now sign in.");
      navigate("/login");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not reset password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-900 dark:bg-[#080b12] dark:text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-grid-pattern opacity-50 dark:opacity-25"
      />

      <header className="relative flex items-center justify-between px-4 py-5 sm:px-8">
        <Link to="/">
          <BrandLogo subtitle="Account Recovery" />
        </Link>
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
      </header>

      <main className="relative mx-auto flex max-w-md flex-col justify-center px-4 py-10">
        <div className="surface-card rounded-2xl p-7 sm:p-8 shadow-elevated">
          {/* 3-Step Visual Stepper */}
          <div className="mb-6 grid grid-cols-3 gap-2">
            {stepLabels.map((label, idx) => {
              const num = idx + 1;
              const active = step === num;
              const completed = step > num;
              return (
                <div key={label} className="space-y-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      completed
                        ? "bg-emerald-500"
                        : active
                          ? "bg-indigo-600 dark:bg-indigo-400"
                          : "bg-slate-200 dark:bg-slate-800"
                    }`}
                  />
                  <p
                    className={`text-[11px] font-semibold ${
                      active || completed
                        ? "text-slate-900 dark:text-white"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {num}. {label}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              {step === 1 ? (
                <Mail className="h-5 w-5" />
              ) : step === 2 ? (
                <KeyRound className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {step === 1
                  ? "Reset your password"
                  : step === 2
                    ? "Enter verification code"
                    : "Choose new password"}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {step === 1
                  ? "We'll email a one-time code to verify ownership."
                  : step === 2
                    ? `Sent to ${email}`
                    : "Your OTP has been verified."}
              </p>
            </div>
          </div>

          {step === 1 && (
            <form onSubmit={handleRequestOtp} className="mt-6 space-y-4">
              <Input
                label="Account Email"
                type="email"
                placeholder="you@university.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
                {loading ? "Sending code..." : "Send Verification Code"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
              <Input
                label="One-Time Password (OTP)"
                type="text"
                inputMode="numeric"
                placeholder="6-digit code"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                required
              />
              <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
                {loading ? "Verifying..." : "Verify Code"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Use a different email
              </button>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
              <Input
                label="New Password"
                type="password"
                autoComplete="new-password"
                placeholder="Enter a strong new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
                {loading ? "Updating..." : "Update Password"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>
          )}

          <div className="mt-6 border-t border-slate-200/80 pt-4 text-center dark:border-slate-800">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
