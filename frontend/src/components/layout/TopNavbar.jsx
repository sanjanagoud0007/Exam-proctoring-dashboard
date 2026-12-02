import { useContext } from "react";
import { Link } from "react-router-dom";
import { FiMenu, FiMoon, FiSun } from "react-icons/fi";
import { useTheme } from "../../context/ThemeContext";
import { AuthContext } from "../../context/AuthContext";
import LanguageSelector from "../LanguageSelector";
import Badge from "../ui/Badge";

export const TopNavbar = ({ onMenuClick, title }) => {
  const { theme, toggleTheme } = useTheme();
  const { user } = useContext(AuthContext);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex h-14 items-center gap-3 px-4 lg:px-8">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
        >
          <FiMenu size={20} />
        </button>

        {title && (
          <span className="hidden text-sm font-medium text-slate-600 dark:text-slate-300 sm:block">
            {title}
          </span>
        )}

        <div className="ml-auto flex items-center gap-2.5">
          {user?.role && (
            <Badge variant="neutral" className="hidden sm:inline-flex capitalize">
              {user.role}
            </Badge>
          )}
          <LanguageSelector />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {theme === "dark" ? <FiSun size={16} /> : <FiMoon size={16} />}
          </button>
          <Link
            to="/profile"
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/70 dark:hover:bg-slate-800"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-600 text-xs font-semibold text-white">
              {user?.name?.[0]?.toUpperCase() || "U"}
            </div>
            <span className="hidden text-xs font-medium text-slate-700 dark:text-slate-200 sm:block max-w-[140px] truncate">
              {user?.name || "Account"}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
};

export default TopNavbar;
