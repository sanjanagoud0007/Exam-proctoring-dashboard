import { useContext, useEffect, useState, useMemo } from "react";
import { AuthContext } from "../context/AuthContext";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import Badge from "../components/ui/Badge";
import SearchBar from "../components/ui/SearchBar";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";

const AdminUsers = () => {
  const { user } = useContext(AuthContext);
  const isAdmin = user?.role === "admin";
  const { toast } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [action, setAction] = useState("approve");
  const [roleChanging, setRoleChanging] = useState(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "student",
  });
  const pageSize = 10;

  const fetchUsers = async () => {
    setError("");
    try {
      const { data } = await API.get("/auth/users");
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return users.filter((u) => {
      const matchText =
        !q ||
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q);
      const matchFilter =
        roleFilter === "all"
          ? true
          : roleFilter === "pending"
            ? !u.approved
            : u.role === roleFilter;
      return matchText && matchFilter;
    });
  }, [users, search, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openAction = (target, type) => {
    setSelectedUser(target);
    setAction(type);
    setModalOpen(true);
  };

  const confirmAction = async () => {
    if (!selectedUser) return;
    try {
      if (action === "approve") {
        const { data } = await API.put(
          `/auth/user/${selectedUser._id}/approve`
        );
        setUsers((prev) => prev.map((u) => (u._id === data._id ? data : u)));
        toast(`Approved ${data.name}`, "success");
      } else if (action === "ban") {
        const { data } = await API.put(`/users/${selectedUser._id}/ban`);
        setUsers((prev) =>
          prev.map((u) =>
            u._id === data._id ? { ...u, approved: data.approved } : u
          )
        );
        toast(`Revoked access for ${selectedUser.name}`, "success");
      } else if (action === "delete") {
        await API.delete(`/users/${selectedUser._id}`);
        setUsers((prev) => prev.filter((u) => u._id !== selectedUser._id));
        toast(`Deleted ${selectedUser.name}`, "success");
      }
    } catch (err) {
      toast(getApiErrorMessage(err), "error");
    }
    setModalOpen(false);
    setSelectedUser(null);
  };

  const changeRole = async (targetUser, newRole) => {
    if (!isAdmin) return;
    if (targetUser._id === user._id) {
      toast("You cannot change your own role", "error");
      return;
    }
    setRoleChanging(targetUser._id);
    try {
      const { data } = await API.put(`/auth/user/${targetUser._id}/role`, {
        role: newRole,
      });
      setUsers((prev) =>
        prev.map((u) => (u._id === data._id ? { ...u, role: data.role } : u))
      );
      toast(`Role updated to ${data.role} for ${targetUser.name}`, "success");
    } catch (err) {
      toast(getApiErrorMessage(err, "Role change failed"), "error");
    }
    setRoleChanging(null);
  };

  const createUser = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const { data } = await API.post("/users", form);
      setUsers((prev) => [data, ...prev]);
      toast(`Created ${data.name}`, "success");
      setForm({ name: "", email: "", password: "", role: "student" });
    } catch (err) {
      toast(getApiErrorMessage(err), "error");
    }
    setCreating(false);
  };

  const pendingCount = users.filter((u) => !u.approved).length;

  return (
    <AppLayout title="Users">
      <PageHeader
        title={isAdmin ? "Users & roles" : "Approve students"}
        subtitle={
          isAdmin
            ? "Create accounts, approve registrations, manage roles, or revoke access"
            : "Approve pending student accounts before they take examinations"
        }
      />

      {isAdmin && (
        <GlassCard className="mb-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Create user account
          </h2>
          <form
            onSubmit={createUser}
            className="grid gap-4 md:grid-cols-2 lg:grid-cols-5"
          >
            <Input
              label="Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
            <Input
              label="Password"
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Role
              </label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="student">Student</option>
                <option value="proctor">Proctor</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <Button type="submit" disabled={creating} className="self-end py-2.5">
              {creating ? "Creating…" : "Create user"}
            </Button>
          </form>
        </GlassCard>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: `All (${users.length})` },
            { id: "pending", label: `Pending (${pendingCount})` },
            { id: "student", label: "Students" },
            ...(isAdmin
              ? [
                  { id: "proctor", label: "Proctors" },
                  { id: "admin", label: "Admins" },
                ]
              : []),
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setRoleFilter(tab.id);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors ${
                roleFilter === tab.id
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="flex-1">
            <SearchBar
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or email…"
            />
          </div>
          <Button variant="secondary" onClick={fetchUsers}>
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500 py-8">Loading users…</p>
      ) : error ? (
        <GlassCard className="p-6 text-sm text-red-600 dark:text-red-400">
          {error}
        </GlassCard>
      ) : paginated.length === 0 ? (
        <GlassCard className="p-10 text-center text-sm text-slate-500">
          No matching users found.
        </GlassCard>
      ) : (
        <GlassCard className="overflow-x-auto p-0">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {paginated.map((u) => (
                <tr key={u._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                    {u.name}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                    {u.email}
                  </td>
                  <td className="py-3 px-4">
                    {isAdmin && u._id !== user._id ? (
                      <select
                        value={u.role}
                        disabled={roleChanging === u._id}
                        onChange={(e) => changeRole(u, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium capitalize text-slate-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      >
                        <option value="student">student</option>
                        <option value="proctor">proctor</option>
                        <option value="admin">admin</option>
                      </select>
                    ) : (
                      <span className="capitalize text-slate-700 dark:text-slate-300">
                        {u.role}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <Badge variant={u.approved ? "success" : "warning"}>
                      {u.approved ? "Active" : "Pending"}
                    </Badge>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex justify-end flex-wrap gap-2">
                      {!u.approved && (
                        <Button size="sm" onClick={() => openAction(u, "approve")}>
                          Approve
                        </Button>
                      )}
                      {u.approved && u.role !== "admin" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openAction(u, "ban")}
                        >
                          Revoke
                        </Button>
                      )}
                      {u.role !== "admin" && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => openAction(u, "delete")}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800">
            <span className="tabular-nums">
              Page {page} of {totalPages} ({filtered.length} users)
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Prev
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </GlassCard>
      )}

      <ConfirmModal
        open={modalOpen}
        confirmVariant={action === "approve" ? "primary" : "danger"}
        confirmLabel={
          action === "approve"
            ? "Approve"
            : action === "ban"
              ? "Revoke access"
              : "Delete account"
        }
        title={
          action === "approve"
            ? `Approve ${selectedUser?.name}?`
            : action === "ban"
              ? `Revoke access for ${selectedUser?.name}?`
              : `Delete ${selectedUser?.name}?`
        }
        message={
          action === "delete"
            ? "This permanently deletes the user account and all of their attempts, drafts, logs, sessions, and recordings."
            : action === "ban"
              ? "The user will see a pending-approval screen until re-approved."
              : "This activates the account immediately."
        }
        onCancel={() => setModalOpen(false)}
        onConfirm={confirmAction}
      />
    </AppLayout>
  );
};

export default AdminUsers;
