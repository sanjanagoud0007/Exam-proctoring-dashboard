import { useContext, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Clock, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import BrandLogo from "./BrandLogo";
import Button from "./ui/Button";

function PendingApproval({ user, onRefresh, onLogout }) {
  const [checking, setChecking] = useState(false);
  const { toast } = useToast();

  const handleCheck = async () => {
    setChecking(true);
    try {
      const updated = await onRefresh();
      if (updated?.approved) {
        toast.success("Account approved! Redirecting to workspace...");
      } else {
        toast.info("Your account is still awaiting administrator approval.");
      }
    } catch {
      toast.error("Could not refresh account status right now.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f4f6fa] p-4 dark:bg-[#080b12]">
      <div className="mb-6">
        <BrandLogo subtitle="Approval Queue" />
      </div>
      <div className="surface-card w-full max-w-md rounded-2xl p-7 text-center shadow-elevated">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400">
          <Clock className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
          Approval Pending
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Hi <span className="font-semibold">{user?.name}</span>, your{" "}
          <span className="font-semibold capitalize">{user?.role}</span> account is awaiting
          verification from an administrator before you can access protected rooms.
        </p>

        <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
          <ShieldCheck className="h-4 w-4 text-indigo-500" />
          <span>Registered email: {user?.email}</span>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Button
            variant="primary"
            size="md"
            className="flex-1"
            onClick={handleCheck}
            disabled={checking}
            icon={RefreshCw}
          >
            {checking ? "Checking..." : "Refresh Status"}
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={onLogout}
            icon={LogOut}
          >
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function ProtectedRoute({
  children,
  allowedRoles,
  allowPending = false,
}) {
  const { user, refreshUser, logout } = useContext(AuthContext);
  const navigate = useNavigate();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.approved === false && !allowPending) {
    return (
      <PendingApproval
        user={user}
        onRefresh={refreshUser}
        onLogout={() => {
          logout();
          navigate("/login");
        }}
      />
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const home =
      user.role === "admin"
        ? "/admin"
        : user.role === "proctor"
          ? "/proctor"
          : "/dashboard";
    return <Navigate to={home} replace />;
  }

  return children;
}
