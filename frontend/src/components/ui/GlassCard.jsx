export const GlassCard = ({
  children,
  className = "",
  hover = false,
}) => (
  <div
    className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${
      hover ? "transition-colors hover:border-slate-300 dark:hover:border-slate-700" : ""
    } ${className}`}
  >
    {children}
  </div>
);

export default GlassCard;
