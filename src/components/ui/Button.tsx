import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";

const base =
  "group inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-6 text-base font-bold select-none";
const variants = {
  // default · hover · pressed(active) · loading · disabled
  primary:
    "bg-brand-action text-white hover:bg-brand-action-hover active:bg-brand-action-active disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white/55 data-loading:disabled:cursor-progress data-loading:disabled:bg-brand-action data-loading:disabled:text-white",
  outline:
    "border-2 border-brand-action bg-transparent text-brand-action hover:bg-surface-light active:bg-surface-light/70 disabled:cursor-not-allowed disabled:opacity-50",
};

type Variant = keyof typeof variants;

export function Button({
  variant = "primary",
  arrow = true,
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; arrow?: boolean; loading?: boolean }) {
  return (
    <button
      className={`${base} ${variants[variant]} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-loading={loading || undefined}
      {...props}
    >
      {children}
      {loading ? (
        <Loader2 aria-hidden className="size-5 animate-spin" />
      ) : (
        arrow && <ArrowRight aria-hidden className="size-5 transition-transform duration-150 group-hover:translate-x-0.5" />
      )}
    </button>
  );
}

export function LinkButton({
  href,
  children,
  className = "",
  arrow = true,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  arrow?: boolean;
}) {
  return (
    <Link href={href} className={`press ${base} ${variants.primary} ${className}`}>
      {children}
      {arrow && <ArrowRight aria-hidden className="size-5 transition-transform duration-150 group-hover:translate-x-0.5" />}
    </Link>
  );
}
