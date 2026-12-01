import { ScreenHeader } from "@/components/brand/ScreenHeader";

export function TrackerShell({
  children,
  action,
  back,
  end,
  title,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  back?: React.ReactNode;
  end?: React.ReactNode;
  title?: React.ReactNode;
}) {
  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[30rem] flex-col overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-10 bottom-16 h-32 w-3/4 rounded-[100%_100%_0_0] bg-brand/10" />
      <ScreenHeader left={back} right={end} />
      <main id="main" className="stagger relative flex-1 px-6 pb-8 pt-3">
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
