import { useState, useContext } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import AppLayout from "./layout/AppLayout";
import GlassCard from "./ui/GlassCard";
import Button from "./ui/Button";
import { getApiErrorMessage } from "../utils/apiError";

const PendingApproval = () => {
  const navigate = useNavigate();
  const { user, refreshUser, logout } = useContext(AuthContext);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  const checkStatus = async () => {
    setChecking(true);
    setError("");
    try {
      const updated = await refreshUser();
      if (updated.approved) {
        const dest =
          updated.role === "proctor"
            ? "/proctor"
            : updated.role === "admin"
              ? "/admin"
              : "/dashboard";
        navigate(dest, { replace: true });
      } else {
        setError("Your account is still awaiting approval.");
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not check approval status"));
    }
    setChecking(false);
  };

  const isProctor = user?.role === "proctor";

  return (
    <AppLayout title="Pending approval">
      <div className="mx-auto mt-8 max-w-lg space-y-5">
        <GlassCard>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            Account pending approval
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {isProctor ? (
              <>
                Proctor accounts require activation by a platform{" "}
                <strong className="text-slate-900 dark:text-slate-200">admin</strong>{" "}
                before you can create or monitor exams.
              </>
            ) : (
              <>
                An{" "}
                <strong className="text-slate-900 dark:text-slate-200">
                  administrator or proctor
                </strong>{" "}
                must approve your student account before you can enter exams.
              </>
            )}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Signed in as <span className="font-medium">{user?.email}</span> ({user?.role})
          </p>

          {error && (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              {error}
            </p>
          )}

          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button disabled={checking} onClick={checkStatus}>
              {checking ? "Checking…" : "Refresh status"}
            </Button>
            <Button variant="secondary" onClick={() => navigate("/profile")}>
              Account settings
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                logout();
                navigate("/login", { replace: true });
              }}
            >
              Sign out
            </Button>
          </div>
        </GlassCard>

        <GlassCard>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Next steps
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {isProctor
              ? "Ask a platform administrator to approve your proctor account under Users & Roles, then click Refresh status above."
              : "Ask your proctor to approve your email under Approve students, then click Refresh status above."}
          </p>
        </GlassCard>
      </div>
    </AppLayout>
  );
};

const isPendingApproval = (user) =>
  user && user.role !== "admin" && user.approved !== true;

const ProtectedRoute = ({ children, allowedRoles, allowPending }) => {
  const { user } = useContext(AuthContext);

  if (!user?.token) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles?.length && !allowedRoles.includes(user.role)) {
    if (user.role === "admin") return <Navigate to="/admin" replace />;
    if (user.role === "proctor") return <Navigate to="/proctor" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  if (isPendingApproval(user) && !allowPending) {
    return <PendingApproval />;
  }

  return children;
};

export default ProtectedRoute;
