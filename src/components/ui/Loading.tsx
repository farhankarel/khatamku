import { Loader2 } from "lucide-react";

export function Loading({ label = "Memuat…" }: { label?: string }) {
  return (
    <div role="status" className="mt-24 flex flex-col items-center gap-3 text-text-soft">
      <Loader2 aria-hidden className="size-7 animate-spin text-brand" />
      <span className="text-sm">{label}</span>
    </div>
  );
}
