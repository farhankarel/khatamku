"use client";

import { useId, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  WEEKDAYS_SHORT,
  calendarDayDifference,
  daysInMonth,
  formatDateId,
  isValidIsoDate,
  monthName,
  parseIso,
  toIso,
  weekdayOf,
} from "@/lib/khatam/dates";
import { Sheet } from "./Sheet";

export function DatePickerSheet({
  open,
  onClose,
  onConfirm,
  title,
  value,
  min,
  max,
  today,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (iso: string) => void;
  title: string;
  value: string | null;
  min: string;
  max: string;
  today: string;
}) {
  const titleId = useId();
  return (
    <Sheet open={open} onClose={onClose} title={title} titleId={titleId}>
      <PickerBody onConfirm={onConfirm} value={value} min={min} max={max} today={today} />
    </Sheet>
  );
}

/** Mounted only while the sheet is open, so its state always starts from the current value. */
function PickerBody({
  onConfirm,
  value,
  min,
  max,
  today,
}: {
  onConfirm: (iso: string) => void;
  value: string | null;
  min: string;
  max: string;
  today: string;
}) {
  const seed = value ?? (calendarDayDifference(today, min) >= 0 ? today : min);
  const [selected, setSelected] = useState<string | null>(value);
  const [view, setView] = useState(() => parseIso(seed)!);

  const inRange = (iso: string) => calendarDayDifference(iso, min) >= 0 && calendarDayDifference(max, iso) >= 0;
  const first = weekdayOf(toIso(view.y, view.m, 1));
  const total = daysInMonth(view.y, view.m);
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];

  const shift = (delta: number) => {
    const t = view.y * 12 + (view.m - 1) + delta;
    setView({ y: Math.floor(t / 12), m: (t % 12) + 1, d: 1 });
  };

  return (
    <>
      <p className="mb-3 text-2xl font-bold" aria-live="polite">
        {selected ? formatDateId(selected) : "Belum dipilih"}
      </p>

      <div className="mb-2 flex items-center justify-between">
        <p className="font-semibold" aria-live="polite">
          {monthName(view.m)} {view.y}
        </p>
        <div className="flex">
          <button type="button" onClick={() => shift(-1)} aria-label="Bulan sebelumnya" className="grid size-11 place-items-center rounded-full hover:bg-surface-light">
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <button type="button" onClick={() => shift(1)} aria-label="Bulan berikutnya" className="grid size-11 place-items-center rounded-full hover:bg-surface-light">
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </div>
      </div>

      <div role="grid" aria-label={`${monthName(view.m)} ${view.y}`} className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS_SHORT.map((w) => (
          <div key={w} role="columnheader" className="py-1 text-xs font-semibold text-text-muted">
            {w}
          </div>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <div key={`e${i}`} role="gridcell" />;
          const iso = toIso(view.y, view.m, day);
          const disabled = !inRange(iso);
          const isSel = iso === selected;
          const isToday = iso === today;
          return (
            <div key={iso} role="gridcell" className="grid place-items-center">
              <button
                type="button"
                disabled={disabled}
                aria-pressed={isSel}
                aria-label={formatDateId(iso) + (isToday ? " (hari ini)" : "")}
                aria-current={isToday ? "date" : undefined}
                onClick={() => setSelected(iso)}
                className={[
                  "size-11 rounded-full text-sm font-medium",
                  isSel ? "pop bg-brand-action text-white" : "hover:bg-surface-light active:bg-brand/20",
                  isToday && !isSel ? "ring-2 ring-brand-action" : "",
                  disabled ? "cursor-not-allowed text-text-muted/40 hover:bg-transparent" : "",
                ].join(" ")}
              >
                {day}
              </button>
            </div>
          );
        })}
      </div>

      <label className="mt-4 block text-sm font-semibold">
        Atau ketik tanggal
        <input
          type="date"
          min={min}
          max={max}
          value={selected ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            if (isValidIsoDate(v) && inRange(v)) {
              setSelected(v);
              setView(parseIso(v)!);
            }
          }}
          className="field mt-1 block min-h-11 w-full rounded-xl border-text-muted/40 px-3 font-normal"
        />
      </label>

      <button
        type="button"
        disabled={!selected}
        onClick={() => selected && onConfirm(selected)}
        className="mt-5 min-h-12 w-full rounded-xl bg-brand-action text-base font-bold text-white hover:bg-brand-action-hover active:bg-brand-action-active disabled:cursor-not-allowed disabled:bg-text-muted/30"
      >
        Pilih
      </button>
    </>
  );
}
