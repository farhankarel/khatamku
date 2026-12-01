import { Logo } from "@/components/brand/Logo";

export function TrackerShell({
  children,
  action,
  back,
  title,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  back?: React.ReactNode;
  title?: React.ReactNode;
}) {
  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[30rem] flex-col overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-10 bottom-16 h-32 w-3/4 rounded-[100%_100%_0_0] bg-brand/10" />
      <header className="relative flex items-center justify-center px-6 pt-6">
        {back && <div className="absolute left-3 top-5">{back}</div>}
        <Logo width={80} />
      </header>
      <main id="main" className="stagger relative flex-1 px-6 pb-8 pt-5">
        {title && <h1 className="mb-5 text-center text-2xl font-bold">{title}</h1>}
        {children}
      </main>
      {action && (
        <div className="sticky bottom-0 z-10 bg-canvas/95 px-6 pt-3 backdrop-blur" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
          {action}
        </div>
      )}
    </div>
  );
}
