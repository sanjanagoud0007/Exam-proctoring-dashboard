import { Link } from "react-router-dom";
import { FiChevronRight } from "react-icons/fi";

export const PageHeader = ({ title, subtitle, breadcrumbs, action }) => (
  <div className="mb-6 flex flex-col gap-3 border-b border-slate-200 pb-5 dark:border-slate-800 sm:flex-row sm:items-end sm:justify-between">
    <div>
      {breadcrumbs?.length > 0 && (
        <nav
          aria-label="Breadcrumb"
          className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"
        >
          {breadcrumbs.map((bc, idx) => (
            <span key={bc.label} className="flex items-center gap-1.5">
              {idx > 0 && <FiChevronRight size={12} />}
              {bc.to ? (
                <Link
                  to={bc.to}
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  {bc.label}
                </Link>
              ) : (
                <span className="text-slate-700 dark:text-slate-200">
                  {bc.label}
                </span>
              )}
            </span>
          ))}
        </nav>
      )}
      <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {subtitle}
        </p>
      )}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export default PageHeader;
