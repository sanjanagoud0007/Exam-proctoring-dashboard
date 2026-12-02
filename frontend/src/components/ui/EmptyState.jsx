export const EmptyState = ({ icon: Icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/50 py-12 px-6 text-center dark:border-slate-700 dark:bg-slate-900/40">
    {Icon && (
      <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400">
        <Icon size={24} />
      </div>
    )}
    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
      {title}
    </h3>
    {description && (
      <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
        {description}
      </p>
    )}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export default EmptyState;
