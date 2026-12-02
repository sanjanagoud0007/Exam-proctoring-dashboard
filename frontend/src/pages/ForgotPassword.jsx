import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiMail, FiKey, FiLock, FiClock } from "react-icons/fi";
import API from "../services/api";
import { useToast } from "../context/ToastContext";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";

const ForgotPassword = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetToken, setResetToken] = useState("");

  const [expiryTime, setExpiryTime] = useState(300);
  const [resendCooldown, setResendCooldown] = useState(0);
  const timerRef = useRef(null);
  const cooldownRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, []);

  useEffect(() => {
    if (step === 2 && expiryTime > 0) {
      timerRef.current = setInterval(() => {
        setExpiryTime((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            toast("OTP has expired. Please request a new one.", "error");
            setStep(1);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [step, expiryTime, toast]);

  useEffect(() => {
    if (resendCooldown > 0) {
      cooldownRef.current = setInterval(() => {
        setResendCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(cooldownRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, [resendCooldown]);

  const requestOtp = async (e) => {
    if (e) e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      toast("Please enter your email address", "error");
      return;
    }

    setLoading(true);
    try {
      const { data } = await API.post("/auth/forgot-password", { email: trimmedEmail });
      toast(data.message || "Verification code sent", "success");
      setStep(2);
      setExpiryTime(300);
      setResendCooldown(60);
    } catch (err) {
      toast(err.response?.data?.message || "Failed to send verification code", "error");
    }
    setLoading(false);
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    const trimmedOtp = otp.trim();
    if (!trimmedOtp || trimmedOtp.length !== 6) {
      toast("Enter the 6-digit verification code", "error");
      return;
    }

    setLoading(true);
    try {
      const { data } = await API.post("/auth/verify-otp", {
        email: email.trim().toLowerCase(),
        otp: trimmedOtp,
      });
      toast("OTP verified. Set your new password.", "success");
      setResetToken(data.resetToken);
      setStep(3);
    } catch (err) {
      toast(err.response?.data?.message || "Invalid OTP code", "error");
    }
    setLoading(false);
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    if (!password || !confirmPassword) {
      toast("All fields are required", "error");
      return;
    }
    if (password !== confirmPassword) {
      toast("Passwords do not match", "error");
      return;
    }
    const passwordOk =
      password.length >= 8 &&
      /[a-z]/.test(password) &&
      /[A-Z]/.test(password) &&
      /[0-9]/.test(password);
    if (!passwordOk) {
      toast("Password needs 8+ chars with uppercase, lowercase, and a number", "error");
      return;
    }

    setLoading(true);
    try {
      const { data } = await API.post("/auth/reset-password", {
        token: resetToken,
        password,
      });
      toast(data.message || "Password updated successfully", "success");
      navigate("/login");
    } catch (err) {
      toast(err.response?.data?.message || "Failed to update password", "error");
    }
    setLoading(false);
  };

  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <Link to="/" className="text-lg font-semibold text-indigo-600 dark:text-indigo-400">
            ProctorAI
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {step === 1 && (
            <>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                Reset Password
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 mb-6">
                Enter your email address to receive a 6-digit verification code.
              </p>

              <form onSubmit={requestOtp} className="space-y-4">
                <Input
                  label="Email address"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu"
                  autoComplete="email"
                />
                <Button type="submit" disabled={loading} icon={FiMail} className="w-full py-2.5">
                  {loading ? "Sending code…" : "Send verification code"}
                </Button>
              </form>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                Verify OTP
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 mb-6">
                Enter the 6-digit code sent to{" "}
                <strong className="text-slate-800 dark:text-slate-200">{email}</strong>.
              </p>

              <form onSubmit={verifyOtp} className="space-y-4">
                <Input
                  label="Verification code"
                  type="text"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  className="text-center text-lg tracking-[0.4em] font-mono font-semibold"
                />

                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <FiClock className="text-amber-500" />
                    <span>Expires in</span>
                    <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                      {formatTime(expiryTime)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={() => requestOtp(null)}
                    className="font-medium text-indigo-600 hover:underline disabled:text-slate-400 disabled:no-underline dark:text-indigo-400"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                  </button>
                </div>

                <Button type="submit" disabled={loading} icon={FiKey} className="w-full py-2.5">
                  {loading ? "Verifying…" : "Verify & proceed"}
                </Button>
              </form>

              <button
                type="button"
                onClick={() => setStep(1)}
                className="mt-4 w-full text-center text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Use a different email
              </button>
            </>
          )}

          {step === 3 && (
            <>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                Set new password
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 mb-6">
                Minimum 8 characters with uppercase, lowercase, and numbers.
              </p>

              <form onSubmit={resetPassword} className="space-y-4">
                <Input
                  label="New password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
                <Input
                  label="Confirm password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
                <Button type="submit" disabled={loading} icon={FiLock} className="w-full py-2.5">
                  {loading ? "Updating…" : "Update password"}
                </Button>
              </form>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Remember your password?{" "}
          <Link to="/login" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default ForgotPassword;
