/**
 * Bespoke precision shield-reticle SVG mark for ProctorAI.
 */
const BrandLogo = ({ subtitle = null, compact = false }) => (
  <div className="inline-flex items-center gap-2.5 select-none">
    <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm ring-1 ring-indigo-500/30">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M12 2.5L4.5 5.8V11.6C4.5 16.5 7.7 20.9 12 22C16.3 20.9 19.5 16.5 19.5 11.6V5.8L12 2.5Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="11.5" r="2.6" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M12 7.2V8.9M12 14.1V15.8M7.7 11.5H9.4M14.6 11.5H16.3"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </div>
    {!compact && (
      <div className="leading-none">
        <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
          Proctor<span className="text-indigo-600 dark:text-indigo-400">AI</span>
        </span>
        {subtitle && (
          <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 capitalize">
            {subtitle}
          </p>
        )}
      </div>
    )}
  </div>
);

export default BrandLogo;
