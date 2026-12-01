import Link from "next/link";
import { ArrowLeft, X } from "lucide-react";
import { ICON_BTN, ScreenHeader } from "@/components/brand/ScreenHeader";

/** Dark onboarding column: logo, optional progress, scrolling content, sticky bottom action. */
export function SetupShell({
  step,
  title,
  subtitle,
  children,
  action,
  titleId = "page-title",
  backHref,
}: {
  step?: 1 | 2 | 3;
  backHref?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  action: React.ReactNode;
  titleId?: string;
}) {
  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[30rem] flex-col overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[60%] size-40 -translate-x-1/2 rounded-full bg-brand/10" />
      <div aria-hidden className="pointer-events-none absolute -right-10 bottom-16 h-32 w-3/4 rounded-[100%_100%_0_0] bg-brand/10" />
      <ScreenHeader
        left={
          backHref ? (
            <Link href={backHref} aria-label="Kembali" className={ICON_BTN}>
              <ArrowLeft aria-hidden className="size-5" />
            </Link>
          ) : undefined
        }
        right={
          <Link href="/" aria-label="Tutup dan kembali ke beranda" title="Kembali ke beranda" className={ICON_BTN}>
            <X aria-hidden className="size-5" />
          </Link>
        }
      />
      <main id="main" className="stagger relative flex flex-1 flex-col px-6 pb-6 pt-4">
        {step && (
          <div className="mb-10 mt-2">
            <div className="relative text-center">
              <p className="text-base">Langkah {step} dari 3</p>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={3}
              aria-valuenow={step}
              aria-label={`Langkah ${step} dari 3`}
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/25"
            >
              <div className="bar-step h-full rounded-full bg-brand" style={{ width: `${(step / 3) * 100}%`, ["--from" as string]: `${((step - 1) / 3) * 100}%` }} />
            </div>
          </div>
        )}
        <h1 id={titleId} className="text-balance text-center text-[1.75rem] font-bold leading-tight sm:text-4xl">
          {title}
        </h1>
        {subtitle && <p className="mt-3 text-center text-base text-text-soft">{subtitle}</p>}
        <div className="mt-8 flex-1">{children}</div>
      </main>
      <div className="sticky bottom-0 z-10 bg-canvas/95 px-6 pt-3 backdrop-blur" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
        {action}
      </div>
    </div>
  );
}
