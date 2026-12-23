import { motion } from "framer-motion";

const accentThemes = {
  indigo: {
    bar: "bg-indigo-500",
    chip: "bg-indigo-50 text-indigo-600 ring-1 ring-indigo-500/15 dark:bg-indigo-500/12 dark:text-indigo-400 dark:ring-indigo-400/20",
  },
  emerald: {
    bar: "bg-emerald-500",
    chip: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/15 dark:bg-emerald-500/12 dark:text-emerald-400 dark:ring-emerald-400/20",
  },
  amber: {
    bar: "bg-amber-500",
    chip: "bg-amber-50 text-amber-600 ring-1 ring-amber-500/15 dark:bg-amber-500/12 dark:text-amber-400 dark:ring-amber-400/20",
  },
  rose: {
    bar: "bg-rose-500",
    chip: "bg-rose-50 text-rose-600 ring-1 ring-rose-500/15 dark:bg-rose-500/12 dark:text-rose-400 dark:ring-rose-400/20",
  },
  sky: {
    bar: "bg-sky-500",
    chip: "bg-sky-50 text-sky-600 ring-1 ring-sky-500/15 dark:bg-sky-500/12 dark:text-sky-400 dark:ring-sky-400/20",
  },
};

export function StatCard({ label, value, icon: Icon, trend, accentColor = "indigo" }) {
  const theme = accentThemes[accentColor] || accentThemes.indigo;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="surface-card group relative overflow-hidden rounded-2xl p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover"
    >
      <div
        aria-hidden="true"
        className={`absolute inset-y-4 left-0 w-[3px] rounded-r-full ${theme.bar} opacity-80 transition-opacity group-hover:opacity-100`}
      />

      <div className="flex items-start justify-between gap-3 pl-1.5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <motion.p
            key={String(value)}
            initial={{ opacity: 0.5, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white"
          >
            {value}
          </motion.p>
          {trend && (
            <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {trend}
            </p>
          )}
        </div>

        {Icon && (
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${theme.chip}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default StatCard;
