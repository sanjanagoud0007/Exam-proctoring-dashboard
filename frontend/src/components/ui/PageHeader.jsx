import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

export function PageHeader({ title, subtitle, breadcrumbs, action, badge }) {
  return (
    <header className="mb-7 border-b border-slate-200/80 pb-5 dark:border-slate-800/80">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav
          aria-label="Breadcrumb"
          className="mb-2.5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"
        >
          {breadcrumbs.map((crumb, idx) => (
            <span key={crumb.label} className="inline-flex items-center gap-1.5">
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
              {crumb.to ? (
                <Link
                  to={crumb.to}
                  className="transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span className="text-slate-700 dark:text-slate-200">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-[1.75rem] dark:text-white">
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && (
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
        {action && <div className="flex shrink-0 items-center gap-2.5">{action}</div>}
      </div>
    </header>
  );
}

export default PageHeader;
