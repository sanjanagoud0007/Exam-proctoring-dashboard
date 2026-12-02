import { useContext } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  FiGrid,
  FiUser,
  FiBarChart2,
  FiAward,
  FiShield,
  FiUsers,
  FiPlusCircle,
  FiList,
  FiVideo,
  FiAlertTriangle,
  FiLogOut,
  FiX,
} from "react-icons/fi";
import { AuthContext } from "../../context/AuthContext";

const linkClass = ({ isActive }) =>
  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive
      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-200"
  }`;

export const Sidebar = ({ open, onClose }) => {
  const { user, setUser } = useContext(AuthContext);
  const navigate = useNavigate();
  const role = user?.role;

  const studentGroups = [
    {
      label: "Assessments",
      items: [
        { to: "/dashboard", icon: FiGrid, label: "Dashboard" },
        { to: "/results", icon: FiBarChart2, label: "My Results" },
        { to: "/leaderboard", icon: FiAward, label: "Leaderboard" },
      ],
    },
    {
      label: "Integrity & Account",
      items: [
        { to: "/violations", icon: FiAlertTriangle, label: "Violations" },
        { to: "/profile", icon: FiUser, label: "Settings" },
      ],
    },
  ];

  const proctorGroups = [
    {
      label: "Monitoring",
      items: [
        { to: "/proctor", icon: FiShield, label: "Live monitor" },
        { to: "/proctor/recordings", icon: FiVideo, label: "Recordings" },
        { to: "/violations", icon: FiAlertTriangle, label: "Violations" },
      ],
    },
    {
      label: "Exams & Students",
      items: [
        { to: "/proctor/exams", icon: FiList, label: "My Exams" },
        { to: "/proctor/exams/create", icon: FiPlusCircle, label: "Create exam" },
        { to: "/proctor/users", icon: FiUsers, label: "Approve students" },
        { to: "/results", icon: FiBarChart2, label: "Analytics & CSV" },
      ],
    },
    {
      label: "Account",
      items: [{ to: "/profile", icon: FiUser, label: "Settings" }],
    },
  ];

  const adminGroups = [
    {
      label: "Administration",
      items: [
        { to: "/admin", icon: FiGrid, label: "Overview" },
        { to: "/admin/users", icon: FiUsers, label: "Users & Roles" },
      ],
    },
    {
      label: "Exams & Monitoring",
      items: [
        { to: "/admin/exams", icon: FiList, label: "All Exams" },
        { to: "/admin/exams/create", icon: FiPlusCircle, label: "Create exam" },
        { to: "/results", icon: FiBarChart2, label: "Analytics & CSV" },
        { to: "/admin/recordings", icon: FiVideo, label: "Recordings" },
        { to: "/violations", icon: FiAlertTriangle, label: "Violations" },
      ],
    },
    {
      label: "Account",
      items: [{ to: "/profile", icon: FiUser, label: "Settings" }],
    },
  ];

  const groups =
    role === "admin"
      ? adminGroups
      : role === "proctor"
        ? proctorGroups
        : studentGroups;

  const logout = () => {
    localStorage.removeItem("userInfo");
    setUser(null);
    navigate("/login");
  };

  const renderContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white p-4 dark:bg-slate-900">
      <div className="mb-6 flex items-center justify-between px-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
            P
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white leading-none">
              ProctorAI
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-500 capitalize">
              {role || "student"} workspace
            </p>
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <FiX size={18} />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end={l.to === "/admin" || l.to === "/proctor" || l.to === "/dashboard" || l.to === "/admin/exams" || l.to === "/proctor/exams"}
                  className={linkClass}
                  onClick={onClose}
                >
                  <l.icon size={16} />
                  {l.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
        >
          <FiLogOut size={16} />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden border-r border-slate-200 dark:border-slate-800 lg:flex lg:w-64 lg:flex-col">
        {renderContent(false)}
      </aside>
      {open && (
        <aside className="fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200 shadow-xl dark:border-slate-800 lg:hidden">
          {renderContent(true)}
        </aside>
      )}
    </>
  );
};

export default Sidebar;
