export const Skeleton = ({ className = "h-4 w-full" }) => (
  <div
    className={`animate-pulse rounded-lg bg-slate-200/80 dark:bg-slate-800/80 ${className}`}
  />
);

export const SkeletonCard = () => (
  <div className="surface-card rounded-2xl p-5 space-y-3.5">
    <Skeleton className="h-4 w-1/3" />
    <Skeleton className="h-7 w-1/2" />
    <Skeleton className="h-3.5 w-3/4" />
  </div>
);

export const SkeletonTable = ({ rows = 5 }) => (
  <div className="surface-card overflow-hidden rounded-2xl p-5 space-y-3">
    <Skeleton className="h-5 w-44" />
    {Array.from({ length: rows }).map((_, idx) => (
      <div
        key={idx}
        className="flex items-center gap-4 border-t border-slate-200/70 pt-3 dark:border-slate-800/80"
      >
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-1/5 ml-auto" />
      </div>
    ))}
  </div>
);

export default Skeleton;
