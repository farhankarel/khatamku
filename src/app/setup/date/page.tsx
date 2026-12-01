"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { SetupShell } from "@/components/setup/SetupShell";
import { useSetup } from "@/components/setup/SetupProvider";
import { Button } from "@/components/ui/Button";
import { DatePickerSheet } from "@/components/ui/DatePickerSheet";
import { approxMonths, formatMonths, formatPages, pagesPerDay } from "@/lib/khatam/calculations";
import { addCalendarMonths, calendarDayDifference, formatDateId, maxSupportedDate, todayInJakarta } from "@/lib/khatam/dates";
import { DATE_RANGE_MESSAGES, validateDateRange } from "@/lib/khatam/validation";

const SHORTCUTS = [
  { label: "6 Bulan", months: 6 },
  { label: "1 Tahun", months: 12 },
  { label: "1,5 Tahun", months: 18 },
];

export default function DateStep() {
  const router = useRouter();
  const { ready, draft, basePlan: plan, patchDraft } = useSetup();
  const [picker, setPicker] = useState<"start" | "end" | null>(null);
  const [hint, setHint] = useState("");
  const today = useMemo(() => todayInJakarta(), []);
  const max = useMemo(() => maxSupportedDate(today), [today]);

  useEffect(() => {
    if (ready && draft.mode !== "DATE") router.replace("/setup");
  }, [ready, draft.mode, router]);

  const { startDate, targetDate } = draft;
  const error = validateDateRange(startDate, targetDate, today);
  const rangeProblem = startDate && targetDate && error ? DATE_RANGE_MESSAGES[error] : "";

  const pickStart = (iso: string) => {
    const clear = targetDate && calendarDayDifference(targetDate, iso) < 0;
    patchDraft({ startDate: iso, targetDate: clear ? null : targetDate });
    setHint(clear ? "Tanggal selesai dihapus karena sebelum tanggal mulai baru. Pilih ulang tanggal selesai." : "");
    setPicker(null);
  };
  const pickEnd = (iso: string) => {
    patchDraft({ targetDate: iso });
    setHint("");
    setPicker(null);
  };

  const months = plan ? approxMonths(plan.durationDays) : null;
  const pages = plan ? pagesPerDay(plan.versesPerDay) : 0;

  return (
    <SetupShell
      step={2}
      backHref="/setup"
      title="Atur tanggal khatam"
      action={
        <Button disabled={!plan} onClick={() => router.push("/setup/resume")}>
          Lanjutkan
        </Button>
      }
    >
      <div className="space-y-5">
        <DateField label="Tanggal Mulai" value={startDate} placeholder="Pilih tanggal mulai" onClick={() => setPicker("start")} />
        <div>
          <DateField label="Tanggal Selesai / Khatam" value={targetDate} placeholder="Pilih tanggal selesai" onClick={() => setPicker("end")} disabled={!startDate} />
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Pintasan tanggal selesai">
            {SHORTCUTS.map((s) => (
              <button
                key={s.label}
                type="button"
                disabled={!startDate}
                onClick={() => startDate && pickEnd(addCalendarMonths(startDate, s.months))}
                className="min-h-11 rounded-full border border-white/40 px-4 text-sm font-semibold hover:-translate-y-0.5 hover:border-white/70 hover:bg-white/10 active:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
              >
                {s.label}
              </button>
            ))}
          </div>
          {!startDate && <p className="mt-2 text-sm text-text-soft">Pilih tanggal mulai dulu untuk memakai pintasan.</p>}
        </div>

        <div aria-live="polite" className="space-y-2">
          {hint && <p className="rounded-lg bg-white/10 p-3 text-sm">{hint}</p>}
          {rangeProblem && <p className="text-sm font-semibold text-danger">{rangeProblem}</p>}
        </div>

        {plan && (
          <div className="on-light rise rounded-2xl bg-surface-light p-4 text-text-dark" aria-live="polite">
            <dl className="space-y-3">
              <div>
                <dt className="text-sm text-text-muted">Durasi khatam</dt>
                <dd className="text-lg font-bold text-brand-action">
                  {plan.durationDays.toLocaleString("id-ID")} hari{months ? ` (± ${formatMonths(months)} bulan)` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-text-muted">Perlu membaca</dt>
                <dd className="text-lg font-bold text-brand-action">
                  {plan.versesPerDay.toLocaleString("id-ID")} ayat (± {formatPages(pages)} halaman) / hari
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-text-muted">Estimasi halaman bersifat kasar dan bergantung pada mushaf.</p>
          </div>
        )}
      </div>

      <DatePickerSheet
        open={picker === "start"}
        onClose={() => setPicker(null)}
        onConfirm={pickStart}
        title="Pilih tanggal mulai"
        value={startDate}
        min={today}
        max={max}
        today={today}
      />
      <DatePickerSheet
        open={picker === "end"}
        onClose={() => setPicker(null)}
        onConfirm={pickEnd}
        title="Pilih tanggal selesai"
        value={targetDate}
        min={startDate ?? today}
        max={max}
        today={today}
      />
    </SetupShell>
  );
}

function DateField({
  label,
  value,
  placeholder,
  onClick,
  disabled,
}: {
  label: string;
  value: string | null;
  placeholder: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <span className="mb-2 block text-sm font-semibold">{label}</span>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label={`${label}: ${value ? formatDateId(value) : "belum dipilih"}`}
        className={`on-light field flex min-h-12 w-full items-center gap-3 rounded-xl bg-white px-4 text-left text-text-dark disabled:cursor-not-allowed disabled:opacity-60 ${value ? "!border-brand-action/60" : ""} focus-visible:!border-brand-action active:bg-surface-light`}
      >
        <CalendarDays aria-hidden className="size-5 text-brand-action" />
        <span className={value ? "font-medium" : "text-text-muted"}>{value ? formatDateId(value) : placeholder}</span>
      </button>
    </div>
  );
}
