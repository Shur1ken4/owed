/**
 * Owed logo: an IOU ticket (notched sides, tear line) with the "O" of Owed punched through it.
 * Pure SVG, no image file, so it stays sharp at every size. Colour follows `currentColor`.
 */
export function LogoMark({ className = "h-5 w-auto" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <mask id="owed-logo-mask">
          <rect width="32" height="32" fill="#fff" />
          <circle cx="2" cy="16" r="3.6" fill="#000" />
          <circle cx="30" cy="16" r="3.6" fill="#000" />
          <circle cx="12.5" cy="16" r="4.6" fill="none" stroke="#000" strokeWidth="2.6" />
          <rect x="21.4" y="9.5" width="2.2" height="3.4" rx="1.1" fill="#000" />
          <rect x="21.4" y="19.1" width="2.2" height="3.4" rx="1.1" fill="#000" />
        </mask>
      </defs>
      <rect x="0.5" y="6" width="31" height="20" rx="4.5" fill="currentColor" mask="url(#owed-logo-mask)" />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-text ${className}`}>
      <LogoMark className="h-7 w-7 text-ink" />
      <span className="font-display text-[26px] italic leading-none tracking-tight">owed</span>
    </span>
  );
}
