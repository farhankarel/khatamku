import Link from "next/link";
import { ArrowRight } from "lucide-react";

const base =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-6 text-base font-bold transition-colors";
const variants = {
  primary: "bg-brand-action text-white hover:bg-brand-action-hover disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white/55",
  outline: "border-2 border-brand-action bg-transparent text-brand-action hover:bg-surface-light disabled:cursor-not-allowed disabled:opacity-50",
};

type Variant = keyof typeof variants;

export function Button({
  variant = "primary",
  arrow = true,
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; arrow?: boolean }) {
  return (
    <button className={`${base} ${variants[variant]} ${className}`} {...props}>
      {children}
      {arrow && <ArrowRight aria-hidden className="size-5" />}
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
    <Link href={href} className={`${base} ${variants.primary} ${className}`}>
      {children}
      {arrow && <ArrowRight aria-hidden className="size-5" />}
    </Link>
  );
}
