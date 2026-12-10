import { useId } from "react";

/** The four-point spark used as the app's mark. Decorative: hidden from screen readers. */
export function Spark({ className = "" }: { className?: string }) {
  const id = useId();
  return (
    <svg className={`spark ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--ember-1)" }} />
          <stop offset="0.55" style={{ stopColor: "var(--ember-2)" }} />
          <stop offset="1" style={{ stopColor: "var(--ember-3)" }} />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        d="M12 1c.6 6.5 4.5 10.4 11 11-6.5.6-10.4 4.5-11 11-.6-6.5-4.5-10.4-11-11 6.5-.6 10.4-4.5 11-11z"
      />
    </svg>
  );
}
