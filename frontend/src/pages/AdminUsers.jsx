import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import EmptyState from "../components/ui/EmptyState";
import ConfirmModal from "../components/ConfirmModal";
import { SkeletonTable } from "../components/ui/Skeleton";

const PAGE_SIZE = 10;

export default function AdminUsers() {
  const { user: currentUser } = useContext(AuthContext);
  const { toast } = useToast();

  const isAdmin = currentUser?.role === "admin";

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all"); // all | student | proctor | admin | pending
  const [sortBy, setSortBy] = useState("name"); // name | role | approved
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("student");
  const [creating, setCreating] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadUsers = useCallback(async () => {
    try {
      const { data } = await API.get("/auth/users");
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load user directory.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleApprove = async (target) => {
    try {
      const { data } = await API.put(`/auth/user/${target._id}/approve`);
      setUsers((prev) =>
        prev.map((u) => (u._id === target._id ? { ...u, approved: data.approved } : u))
      );
      toast.success(`${target.name} approved.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Approval failed.");
    }
  };

  const handleBan = async (target) => {
    try {
      await API.put(`/users/${target._id}/ban`);
      setUsers((prev) =>
        prev.map((u) => (u._id === target._id ? { ...u, approved: false } : u))
      );
      toast.warning(`${target.name}'s access was revoked.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to revoke access.");
    }
  };

  const handleRoleChange = async (target, nextRole) => {
    try {
      await API.put(`/auth/user/${target._id}/role`, { role: nextRole });
      setUsers((prev) =>
        prev.map((u) => (u._id === target._id ? { ...u, role: nextRole } : u))
      );
      toast.success(`Updated ${target.name} to ${nextRole}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Role update failed.");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await API.delete(`/users/${deleteTarget._id}`);
      setUsers((prev) => prev.filter((u) => u._id !== deleteTarget._id));
      toast.success(`${deleteTarget.name} removed.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete user.");
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || !newPassword) {
      toast.error("Please fill out name, email, and password.");
      return;
    }
    setCreating(true);
    try {
      const { data } = await API.post("/users", {
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
      });
      setUsers((prev) => [data, ...prev]);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setCreateOpen(false);
      toast.success(`${data.name} added and approved.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not create user.");
    } finally {
      setCreating(false);
    }
  };

  const pendingCount = useMemo(
    () => users.filter((u) => !u.approved).length,
    [users]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = users.filter((u) => {
      if (tab === "pending" && u.approved) return false;
      if (tab !== "all" && tab !== "pending" && u.role !== tab) return false;
      if (!q) return true;
      return (
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "name") {
        cmp = String(a.name || "").localeCompare(String(b.name || ""));
      } else if (sortBy === "role") {
        cmp = String(a.role || "").localeCompare(String(b.role || ""));
      } else {
        cmp = Number(Boolean(a.approved)) - Number(Boolean(b.approved));
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [users, tab, search, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  return (
    <AppLayout title="User Directory">
      <PageHeader
        title={isAdmin ? "User Directory & Governance" : "Student Directory"}
        subtitle={
          isAdmin
            ? "Approve pending registrations, adjust role permissions, and manage account status."
            : "Review registered students and approve pending student accounts."
        }
        badge={
          pendingCount > 0 ? (
            <Badge variant="warning">{pendingCount} Pending Approval</Badge>
          ) : (
            <Badge variant="success">Queue Clear</Badge>
          )
        }
        action={
          isAdmin && (
            <Button
              variant="primary"
              size="sm"
              icon={UserPlus}
              onClick={() => setCreateOpen((v) => !v)}
            >
              {createOpen ? "Close Form" : "Provision User"}
            </Button>
          )
        }
      />

      {/* Summary Metrics */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Accounts"
          value={loading ? "—" : users.length}
          icon={Users}
          accentColor="indigo"
        />
        <StatCard
          label="Approved Active"
          value={loading ? "—" : users.filter((u) => u.approved).length}
          icon={CheckCircle2}
          accentColor="emerald"
        />
        <StatCard
          label="Awaiting Approval"
          value={loading ? "—" : pendingCount}
          icon={Ban}
          accentColor="amber"
        />
      </div>

      {/* Inline Provision Form */}
      {isAdmin && createOpen && (
        <GlassCard accent className="mb-6 p-5">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Create Pre-Approved Account
          </h2>
          <form
            onSubmit={handleCreateUser}
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <Input
              placeholder="Full name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
            <Input
              type="email"
              placeholder="Email address"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
            />
            <Input
              type="password"
              placeholder="Temporary password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="student">Student</option>
              <option value="proctor">Proctor</option>
              <option value="admin">Admin</option>
            </select>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? "Creating..." : "Create User"}
            </Button>
          </form>
        </GlassCard>
      )}

      {/* Filter & Search Bar */}
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: "All Users" },
            { id: "student", label: "Students" },
            ...(isAdmin
              ? [
                  { id: "proctor", label: "Proctors" },
                  { id: "admin", label: "Admins" },
                ]
              : []),
            { id: "pending", label: `Pending (${pendingCount})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name or email..."
            className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <SkeletonTable rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching users"
          description="Try clearing your search filter or switching tabs."
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      User <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort("role")}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      Role <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort("approved")}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      Status <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {pageItems.map((u) => {
                  const isSelf = String(u._id) === String(currentUser?._id);
                  return (
                    <tr
                      key={u._id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 font-bold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                            {(u.name || "U").charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {u.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {u.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-3.5">
                        {isAdmin && !isSelf ? (
                          <select
                            value={u.role}
                            onChange={(e) => handleRoleChange(u, e.target.value)}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium capitalize text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <option value="student">student</option>
                            <option value="proctor">proctor</option>
                            <option value="admin">admin</option>
                          </select>
                        ) : (
                          <Badge variant="neutral" className="capitalize">
                            {u.role}
                          </Badge>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        <Badge variant={u.approved ? "success" : "warning"}>
                          {u.approved ? "Approved" : "Pending / Restricted"}
                        </Badge>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          {!u.approved && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleApprove(u)}
                            >
                              Approve
                            </Button>
                          )}
                          {isAdmin && u.approved && !isSelf && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleBan(u)}
                            >
                              Revoke
                            </Button>
                          )}
                          {isAdmin && !isSelf && (
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Delete ${u.name}`}
                              onClick={() => setDeleteTarget(u)}
                              className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200/80 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
              <span>
                Page {safePage} of {totalPages} ({filtered.length} accounts)
              </span>
              <div className="flex gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </GlassCard>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete User Account?"
        message={`Permanently delete ${deleteTarget?.name} and all associated attempts, logs, and recordings?`}
        confirmLabel="Delete User"
        confirmVariant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
