import { useState } from "react";
import { Navigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { useContext } from "react";
import AppLayout from "./layout/AppLayout";
import GlassCard from "./ui/GlassCard";
import Button from "./ui/Button";
import { getApiErrorMessage } from "../utils/apiError";

const PendingApproval = () => {
  const { user, refreshUser } = useContext(AuthContext);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  const checkStatus = async () => {
    setChecking(true);
    setError("");
    try {
      const updated = await refreshUser();
      if (updated.approved) {
        // Redirect to the right dashboard after approval
        const dest =
          updated.role === "proctor"
            ? "/proctor"
            : updated.role === "admin"
              ? "/admin"
              : "/dashboard";
        window.location.href = dest;
      } else {
        setError(
          "Still pending. An admin must approve your account (see steps below)."
        );
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not check status"));
    }
    setChecking(false);
  };

  const isProctor = user?.role === "proctor";

  return (
    <AppLayout title="Pending approval">
      <div className="max-w-lg mx-auto mt-12 space-y-6">
        <GlassCard>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Account pending approval
          </h1>
          <p className="mt-3 text-sm text-slate-500">
            {isProctor ? (
              <>
                Proctor accounts require activation by a platform{" "}
                <strong>admin</strong> before you can create or manage exams.
                Updating your profile does <strong>not</strong> activate your
                account.
              </>
            ) : (
              <>
                Updating your profile does <strong>not</strong> approve your
                account. A platform <strong>admin</strong> must approve your
                account before you can take exams.
              </>
            )}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            Signed in as: {user?.email} ({user?.role})
          </p>

          {error && (
            <p className="mt-3 text-sm text-amber-400 rounded-lg bg-amber-500/10 p-3">
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-3">
            <Button disabled={checking} onClick={checkStatus}>
              {checking ? "Checking…" : "Refresh approval status"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => (window.location.href = "/profile")}
            >
              Edit profile
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                localStorage.removeItem("userInfo");
                window.location.href = "/login";
              }}
            >
              Log out &amp; sign in again
            </Button>
          </div>
        </GlassCard>

        <GlassCard>
          <h2 className="font-semibold text-slate-900 dark:text-white">
            How to get approved
          </h2>
          {isProctor ? (
            <p className="mt-3 text-sm text-slate-500">
              Contact the platform administrator and ask them to open{" "}
              <strong>Manage Users</strong> and approve your proctor account.
              Once approved, reload this page and click{" "}
              <strong>Refresh approval status</strong> above.
            </p>
          ) : (
            <p className="mt-3 text-sm text-slate-500">
              Ask your exam proctor to open <strong>Approve students</strong>{" "}
              in the sidebar and approve your email, then click{" "}
              <strong>Refresh approval status</strong> above.
            </p>
          )}
        </GlassCard>
      </div>
    </AppLayout>
  );
};

/**
 * Returns true when the user account requires admin approval before accessing
 * the platform. Applies to both students and proctors (not to admins).
 */
const isPendingApproval = (user) =>
  user && user.role !== "admin" && user.approved !== true;

const ProtectedRoute = ({ children, allowedRoles, allowPending }) => {
  const { user } = useContext(AuthContext);

  if (!user?.token) {
    return <Navigate to="/login" replace />;
  }

  if (
    allowedRoles?.length &&
    !allowedRoles.includes(user.role)
  ) {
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
