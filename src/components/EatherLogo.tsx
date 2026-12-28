'use client';

interface EatherLogoProps {
  compact?: boolean;
  size?: number;
}

export function EatherLogo({ compact = false, size = 34 }: EatherLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_0_14px_rgba(139,92,246,0.55)]"
      >
        <defs>
          <linearGradient id="eather-grad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A855F7" />
            <stop offset="52%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="#070719" stroke="url(#eather-grad)" strokeWidth="2.5" />
        <ellipse cx="32" cy="32" rx="22" ry="10" transform="rotate(-24 32 32)" stroke="url(#eather-grad)" strokeWidth="2" opacity="0.85" />
        <path d="M22 18H42M22 32H37M22 46H42M22 18V46" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="43" cy="32" r="3" fill="#22D3EE" />
      </svg>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-base font-bold tracking-[0.14em] text-[var(--text-primary)]">
            EATHER <span className="text-gradient-eather">AI</span>
          </span>
          <span className="text-[9px] tracking-[0.18em] uppercase text-[var(--text-muted)] mt-0.5">
            Intelligence Beyond Limits
          </span>
        </div>
      )}
    </div>
  );
}

