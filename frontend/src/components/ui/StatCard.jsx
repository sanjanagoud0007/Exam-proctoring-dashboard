import { GlassCard } from "./GlassCard";

export const StatCard = ({ label, value, icon: Icon, trend }) => (
  <GlassCard className="flex items-start justify-between gap-4">
    <div className="min-w-0">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
        {value}
      </p>
      {trend && (
        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          {trend}
        </p>
      )}
    </div>
    {Icon && (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
        <Icon size={18} />
      </div>
    )}
  </GlassCard>
);

export default StatCard;
