"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Star } from "lucide-react";
import { SetupShell } from "@/components/setup/SetupShell";
import { useSetup } from "@/components/setup/SetupProvider";
import { Button } from "@/components/ui/Button";
import { approxMonths, formatMonths } from "@/lib/khatam/calculations";
import { DAILY_PRESETS, TOTAL_VERSES } from "@/lib/khatam/constants";
import { formatDateId } from "@/lib/khatam/dates";
import { versesPerDaySchema } from "@/lib/khatam/validation";

function parseCustom(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const r = versesPerDaySchema.safeParse(Number(t));
  return r.success ? r.data : null;
}

export default function DailyStep() {
  const router = useRouter();
  const { ready, draft } = useSetup();

  useEffect(() => {
    if (ready && draft.mode !== "DAILY") router.replace("/setup");
  }, [ready, draft.mode, router]);

  // Mount the form only after the draft has been restored so initial state is correct.
  if (!ready || draft.mode !== "DAILY") return null;
  return <DailyForm />;
}

function DailyForm() {
  const router = useRouter();
  const { draft, basePlan: plan, patchDraft } = useSetup();
  const restoredCustom = draft.dailySource === "custom" && draft.versesPerDay ? String(draft.versesPerDay) : "";
  const [customOpen, setCustomOpen] = useState(draft.dailySource === "custom");
  const [customText, setCustomText] = useState(restoredCustom);
  const panelId = useId();
  const errId = useId();

  const customValue = parseCustom(customText);
  const customError =
    customOpen && customText.trim() !== "" && customValue === null
      ? `Masukkan angka bulat antara 1 dan ${TOTAL_VERSES.toLocaleString("id-ID")}.`
      : "";

  const choosePreset = (n: number) => {
    setCustomText("");
    setCustomOpen(false);
    patchDraft({ versesPerDay: n, dailySource: "preset" });
  };
  const toggleCustom = () => {
    if (customOpen) {
      setCustomOpen(false);
      if (draft.dailySource === "custom" && customValue === null) patchDraft({ versesPerDay: null, dailySource: null });
    } else {
      setCustomOpen(true);
      patchDraft({ versesPerDay: customValue, dailySource: "custom" });
    }
  };
  const onCustomChange = (text: string) => {
    setCustomText(text);
    patchDraft({ versesPerDay: parseCustom(text), dailySource: "custom" });
  };

  const months = plan ? approxMonths(plan.durationDays) : null;

  return (
    <SetupShell
      step={2}
      backHref="/setup"
      title={<>Berapa ayat yang ingin kamu baca setiap <span className="text-brand">hari</span>?</>}
      action={
        <Button disabled={!plan} onClick={() => router.push("/setup/resume")}>
          Lanjutkan
        </Button>
      }
    >
      <div role="radiogroup" aria-labelledby="page-title" className="flex flex-wrap justify-center gap-3">
        {DAILY_PRESETS.map((n) => {
          const active = draft.dailySource === "preset" && draft.versesPerDay === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => choosePreset(n)}
              className={`on-light relative min-h-12 rounded-full border-2 px-6 text-lg font-medium text-text-dark hover:-translate-y-0.5 hover:shadow-md ${
                active ? "pop border-brand bg-surface-light font-bold" : "border-white bg-white hover:bg-surface-light"
              }`}
            >
              {n} Ayat
              {n === 15 && <Star aria-hidden className="absolute -right-1 -top-2 size-5 fill-yellow-400 text-yellow-500" />}
            </button>
          );
        })}
      </div>

      <div className="my-8 border-t border-brand/30" />
      <p className="mb-3 text-center text-lg">Atau</p>

      <div className="on-light rounded-xl bg-white text-text-dark">
        <button
          type="button"
          onClick={toggleCustom}
          aria-expanded={customOpen}
          aria-controls={panelId}
          className="flex min-h-14 w-full items-center justify-between rounded-xl px-4 text-left text-lg hover:bg-surface-light active:bg-surface-light"
        >
          Tentukan ayat sendiri
          <ChevronDown aria-hidden className={`size-5 transition-transform duration-200 ${customOpen ? "rotate-180" : ""}`} />
        </button>
        <div id={panelId} hidden={!customOpen} className="px-4 pb-4">
          <div className="field-wrap flex items-center gap-3 rounded-xl bg-white px-4">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              aria-label="Jumlah ayat per hari"
              aria-invalid={!!customError}
              aria-describedby={customError ? errId : undefined}
              placeholder="misal: 20"
              value={customText}
              onChange={(e) => onCustomChange(e.target.value)}
              className="min-h-12 w-full bg-transparent text-lg outline-none placeholder:text-text-muted/70"
            />
            <span className="text-text-muted">Ayat</span>
          </div>
          <p id={errId} aria-live="polite" className="mt-2 min-h-5 text-sm font-semibold text-danger-on-light">
            {customError}
          </p>
        </div>
      </div>

      <div aria-live="polite" className="mt-6">
        {plan && (
          <div className="on-light rounded-xl bg-surface-light p-4 text-text-dark">
            <p className="font-bold text-brand-action">
              Kamu akan khatam dalam {plan.durationDays.toLocaleString("id-ID")} hari{months ? ` (± ${formatMonths(months)} bulan)` : ""}
            </p>
            <p className="mt-1 text-sm text-text-muted">
              Mulai {formatDateId(plan.startDate)} · perkiraan selesai {formatDateId(plan.targetDate)}
            </p>
          </div>
        )}
      </div>
    </SetupShell>
  );
}
