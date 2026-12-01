"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** Accessible modal sheet built on native <dialog>: focus trap, Esc, inert background. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  titleId,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  titleId: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet on-light"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // backdrop click
      }}
    >
      {open && (
        <div className="p-5" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-lg font-bold">
              {title}
            </h2>
            <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-11 place-items-center rounded-full hover:bg-surface-light active:bg-brand/20">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
