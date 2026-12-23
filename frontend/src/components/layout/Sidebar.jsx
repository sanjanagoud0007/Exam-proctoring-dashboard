import { useContext } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  FilePlus2,
  ClipboardList,
  Users,
  ShieldAlert,
  Trophy,
  BarChart3,
  Video,
  UserCircle,
  LogOut,
  X,
  Eye,
} from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import BrandLogo from "../BrandLogo";

const studentGroups = [
  {
    label: "Workspace",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/results", label: "My Results", icon: BarChart3 },
      { to: "/violations", label: "Violation Log", icon: ShieldAlert },
      { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/profile", label: "Profile & Settings", icon: UserCircle }],
  },
];

const proctorGroups = [
  {
    label: "Monitoring",
    items: [
      { to: "/proctor", label: "Live Command", icon: Eye },
      { to: "/proctor/exams", label: "Examinations", icon: ClipboardList },
      { to: "/proctor/exams/create", label: "Create Exam", icon: FilePlus2 },
      { to: "/proctor/recordings", label: "Recordings", icon: Video },
    ],
  },
  {
    label: "Analytics & Users",
    items: [
      { to: "/proctor/users", label: "Students", icon: Users },
      { to: "/results", label: "Results & CSV", icon: BarChart3 },
      { to: "/violations", label: "Violation Audit", icon: ShieldAlert },
      { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/profile", label: "Profile & Settings", icon: UserCircle }],
  },
];

const adminGroups = [
  {
    label: "Overview",
    items: [
      { to: "/admin", label: "Control Center", icon: LayoutDashboard },
      { to: "/admin/users", label: "User Directory", icon: Users },
      { to: "/admin/exams", label: "Examinations", icon: ClipboardList },
      { to: "/admin/exams/create", label: "Create Exam", icon: FilePlus2 },
    ],
  },
  {
    label: "Governance",
    items: [
      { to: "/results", label: "Analytics & CSV", icon: BarChart3 },
      { to: "/violations", label: "Violation Audit", icon: ShieldAlert },
      { to: "/admin/recordings", label: "Recordings", icon: Video },
      { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/profile", label: "Profile & Settings", icon: UserCircle }],
  },
];

export function Sidebar({ open, onClose }) {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();

  const role = user?.role || "student";
  const groups =
    role === "admin"
      ? adminGroups
      : role === "proctor"
        ? proctorGroups
        : studentGroups;

  const homePath =
    role === "admin" ? "/admin" : role === "proctor" ? "/proctor" : "/dashboard";

  const handleLogout = () => {
    logout();
    onClose?.();
    navigate("/login");
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-950 border-r border-slate-200/90 dark:border-slate-800/80">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200/80 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => {
            onClose?.();
            navigate(homePath);
          }}
          className="text-left focus:outline-none"
        >
          <BrandLogo subtitle={`${role} portal`} />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Sidebar">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {group.label}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={
                      item.to === "/admin" ||
                      item.to === "/proctor" ||
                      item.to === "/dashboard" ||
                      item.to === "/admin/exams" ||
                      item.to === "/proctor/exams"
                    }
                    onClick={() => onClose?.()}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? "text-indigo-700 dark:text-indigo-300"
                          : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="sidebar-active-pill"
                            transition={{ type: "spring", stiffness: 380, damping: 32 }}
                            className="absolute inset-0 rounded-xl bg-indigo-50 ring-1 ring-indigo-500/20 dark:bg-indigo-500/12 dark:ring-indigo-400/25"
                          />
                        )}
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-indigo-600 dark:bg-indigo-400"
                          />
                        )}
                        <Icon
                          className={`relative z-10 h-4 w-4 shrink-0 transition-colors ${
                            isActive
                              ? "text-indigo-600 dark:text-indigo-400"
                              : "text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="relative z-10 truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200/80 p-3 dark:border-slate-800/80">
        <div className="mb-2 flex items-center gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/80 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
            {(user?.name || "U").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
              {user?.name || "Authenticated User"}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {user?.email || role}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
}

export default Sidebar;
