export function GlassCard({ children, className = "", hover = false, accent = false }) {
  return (
    <div
      className={`surface-card relative overflow-hidden rounded-2xl transition-all duration-200 ${
        hover
          ? "hover:-translate-y-0.5 hover:border-indigo-500/35 hover:shadow-card-hover dark:hover:border-indigo-400/30"
          : ""
      } ${
        accent
          ? "ring-1 ring-indigo-500/20 dark:ring-indigo-400/20"
          : ""
      } ${className}`}
    >
      {accent && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500"
        />
      )}
      {children}
    </div>
  );
}

export default GlassCard;
