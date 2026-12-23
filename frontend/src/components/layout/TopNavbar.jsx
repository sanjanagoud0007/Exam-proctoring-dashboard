import { useContext } from "react";
import { Link } from "react-router-dom";
import { Menu, Moon, Sun, ShieldCheck } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import LanguageSelector from "../LanguageSelector";
import Badge from "../ui/Badge";

export function TopNavbar({ onMenuClick, title }) {
  const { user } = useContext(AuthContext);
  const { theme, toggleTheme } = useTheme();

  const role = user?.role || "student";
  const roleBadgeVariant =
    role === "admin" ? "info" : role === "proctor" ? "warning" : "neutral";

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8 dark:border-slate-800/80 dark:bg-slate-950/85">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-700 transition hover:bg-slate-50 lg:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex items-center gap-2.5">
          <span className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:bg-slate-900 dark:text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            ProctorAI
          </span>
          {title && (
            <span className="truncate font-display text-sm font-semibold text-slate-900 sm:text-base dark:text-white">
              {title}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <Badge variant={roleBadgeVariant} className="hidden sm:inline-flex capitalize">
          {role}
        </Badge>

        <LanguageSelector />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        <Link
          to="/profile"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white py-1 pl-1.5 pr-3 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600 text-[11px] font-bold text-white">
            {(user?.name || "U").charAt(0).toUpperCase()}
          </span>
          <span className="hidden max-w-[120px] truncate sm:inline">
            {user?.name || "Profile"}
          </span>
        </Link>
      </div>
    </header>
  );
}

export default TopNavbar;
