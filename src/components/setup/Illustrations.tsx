/** Simple original illustrations in the brand palette (the supplied 3D renders were not included). */
const wood = "#C9A06A";
const woodDark = "#A57E4B";
const page = "#F6EFE0";

export function CalendarBook({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 80" className={className} aria-hidden>
      <path d="M8 56 48 74l40-18-40-18Z" fill={woodDark} />
      <path d="M8 50 48 68l40-18-40-18Z" fill={wood} />
      <path d="M16 49 48 63l32-14-32-14Z" fill={page} />
      <rect x="36" y="8" width="38" height="42" rx="4" fill="#fff" stroke={woodDark} strokeWidth="2" transform="rotate(-6 55 29)" />
      <rect x="36" y="8" width="38" height="10" rx="4" fill="#50A65C" transform="rotate(-6 55 29)" />
      <text x="53" y="40" textAnchor="middle" fontSize="16" fontWeight="700" fill="#28743A" transform="rotate(-6 55 29)">25</text>
      <circle cx="30" cy="22" r="8" fill="#50A65C" />
      <path d="m26 22 3 3 5-6" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BookStack({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 80" className={className} aria-hidden>
      <path d="M6 60 48 78l42-18-42-18Z" fill={woodDark} />
      <path d="M6 54 48 72l42-18-42-18Z" fill={wood} />
      <path d="M48 36 18 22v26l30 14Z" fill={page} stroke={woodDark} strokeWidth="2" />
      <path d="M48 36 78 22v26L48 62Z" fill="#fff" stroke={woodDark} strokeWidth="2" />
      <path d="M48 36v26" stroke={woodDark} strokeWidth="2" />
      <path d="M52 30 72 22v6l-20 8Z" fill="#50A65C" />
      <rect x="66" y="8" width="20" height="16" rx="3" fill="#28743A" />
      <path d="M70 16h12M70 20h8" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SuccessBook({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 80" className={className} aria-hidden>
      <path d="M8 58 48 76l40-18-40-18Z" fill={woodDark} />
      <path d="M8 52 48 70l40-18-40-18Z" fill={wood} />
      <path d="M18 50 48 63l30-13-30-13Z" fill={page} />
      <circle cx="48" cy="26" r="16" fill="#50A65C" />
      <circle cx="48" cy="26" r="16" fill="none" stroke="#70B479" strokeWidth="3" />
      <path d="m40 26 6 6 11-12" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
