"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Info } from "lucide-react";
import { SetupShell } from "@/components/setup/SetupShell";
import { useSetup } from "@/components/setup/SetupProvider";
import { SurahCombobox } from "@/components/quran/SurahCombobox";
import { Button } from "@/components/ui/Button";
import { approxMonths, formatMonths } from "@/lib/khatam/calculations";
import { formatDateId } from "@/lib/khatam/dates";
import { floorPercent } from "@/lib/khatam/tracker";
import { getSurah } from "@/lib/quran/metadata";
import { globalIndex, isValidPosition } from "@/lib/quran/position";

export default function ResumeStep() {
  const router = useRouter();
  const { ready, draft } = useSetup();
  const planOk = !!draft.mode && (draft.mode === "DATE" ? !!draft.targetDate : !!draft.versesPerDay);

  useEffect(() => {
    if (!ready) return;
    if (!draft.mode) router.replace("/setup");
    else if (!planOk) router.replace(draft.mode === "DATE" ? "/setup/date" : "/setup/daily");
  }, [ready, draft.mode, planOk, router]);

  if (!ready || !draft.mode || !planOk) return null;
  return <ResumeForm />;
}

function ResumeForm() {
  const router = useRouter();
  const { draft, plan, basePlan, patchDraft } = useSetup();
  const initial = draft.startPosition;
  const [choice, setChoice] = useState<"BEGINNING" | "RESUME">(initial?.type ?? "BEGINNING");
  const [surah, setSurah] = useState<number | null>(initial?.type === "RESUME" ? initial.surahNumber : null);
  const [ayahText, setAyahText] = useState(initial?.type === "RESUME" ? String(initial.ayahNumber) : "");
  const ids = { ayah: useId(), hint: useId(), err: useId() };

  // Explicit default: "Mulai dari awal" counts as a choice as soon as the step is visited.
  useEffect(() => {
    if (draft.startPosition === null && choice === "BEGINNING") patchDraft({ startPosition: { type: "BEGINNING" } });
  }, [draft.startPosition, choice, patchDraft]);

  const max = surah ? getSurah(surah)!.verseCount : null;
  const ayah = /^\d+$/.test(ayahText.trim()) ? Number(ayahText.trim()) : null;
  const valid = surah !== null && ayah !== null && isValidPosition(surah, ayah);
  const isFinal = valid && globalIndex(surah!, ayah!) >= 6236;
  let ayahError = "";
  if (choice === "RESUME" && surah && ayahText.trim() !== "" && !valid) ayahError = `Masukkan angka bulat antara 1 dan ${max}.`;
  if (isFinal) ayahError = "Bacaan ini sudah selesai. Untuk perjalanan baru, pilih mulai dari awal atau ubah posisi terakhir.";

  const pick = (c: "BEGINNING" | "RESUME") => {
    setChoice(c);
    if (c === "BEGINNING") patchDraft({ startPosition: { type: "BEGINNING" } });
    else patchDraft({ startPosition: valid && !isFinal ? { type: "RESUME", surahNumber: surah!, ayahNumber: ayah! } : null });
  };
  const onSurah = (n: number | null) => {
    setSurah(n);
    setAyahText(""); // changing surah clears ayah
    patchDraft({ startPosition: null });
  };
  const onAyah = (t: string) => {
    setAyahText(t);
    const a = /^\d+$/.test(t.trim()) ? Number(t.trim()) : null;
    const ok = surah !== null && a !== null && isValidPosition(surah, a) && globalIndex(surah, a) < 6236;
    patchDraft({ startPosition: ok ? { type: "RESUME", surahNumber: surah!, ayahNumber: a! } : null });
  };

  const ready = choice === "BEGINNING" || (valid && !isFinal);
  const showPlan = ready && plan && basePlan;
  const months = plan ? approxMonths(plan.durationDays) : null;

  return (
    <SetupShell
      step={3}
      backHref={draft.mode === "DATE" ? "/setup/date" : "/setup/daily"}
      title="Lanjutkan bacaan terakhir?"
      subtitle="Jika sudah membaca Al-Qur’an, kamu bisa melanjutkan dari ayat terakhir."
      action={
        <Button disabled={!showPlan} onClick={() => router.push("/setup/identity")}>
          Lanjutkan
        </Button>
      }
    >
      <div role="radiogroup" aria-labelledby="page-title" className="grid grid-cols-2 gap-3">
        {(
          [
            ["BEGINNING", "Mulai dari awal"],
            ["RESUME", "Lanjutkan bacaan"],
          ] as const
        ).map(([v, label]) => {
          const sel = choice === v;
          return (
            <label
              key={v}
              className={`card-press flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 text-sm font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#9fe0a8] ${
                sel ? "border-brand bg-brand/10" : "border-white/40"
              }`}
            >
              <input type="radio" name="resume" value={v} checked={sel} onChange={() => pick(v)} className="sr-only" />
              <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-brand">
                {sel && <span className="pop size-3 rounded-full bg-brand" />}
              </span>
              {label}
            </label>
          );
        })}
      </div>

      {choice === "RESUME" && (
        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-[1.5fr_1fr] gap-3">
            <SurahCombobox label="Surat terakhir dibaca" value={surah} onChange={onSurah} />
            <div>
              <label htmlFor={ids.ayah} className="mb-2 block text-sm">
                Ayat terakhir dibaca
              </label>
              <input
                id={ids.ayah}
                inputMode="numeric"
                autoComplete="off"
                placeholder="mis. 100"
                disabled={!surah}
                value={ayahText}
                onChange={(e) => onAyah(e.target.value)}
                aria-invalid={!!ayahError}
                aria-describedby={`${ids.hint} ${ids.err}`}
                className="on-light field min-h-12 w-full rounded-xl bg-white px-4 text-lg text-text-dark placeholder:text-text-muted/70 disabled:opacity-60"
              />
              <p id={ids.hint} className="mt-1 text-xs text-text-soft">
                {max ? `Ayat 1–${max}` : "Pilih surat dulu"}
              </p>
            </div>
          </div>
          <p id={ids.err} aria-live="polite" className="min-h-5 text-sm font-semibold text-danger">
            {ayahError}
          </p>
          <p className="flex gap-2 text-sm text-text-soft">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              Masukkan ayat terakhir yang <strong>sudah selesai</strong> dibaca, bukan ayat berikutnya. Semua ayat sebelumnya dihitung sudah dibaca — kami mengasumsikan kamu membaca berurutan dari Al-Fatihah.
            </span>
          </p>
        </div>
      )}

      <div aria-live="polite" className="mt-6">
        {showPlan && plan && basePlan && (
          <div className="on-light rise rounded-2xl bg-surface-light p-4 text-text-dark">
            <h2 className="flex items-center gap-2 font-bold">
              <CheckCircle2 aria-hidden className="size-6 text-brand-action" />
              {choice === "RESUME" ? "Rencana khatam diperbarui" : "Rencana khatam"}
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 border-b border-text-muted/20 pb-3">
              <div>
                <dt className="text-sm text-text-muted">Sisa bacaan</dt>
                <dd className="text-xl font-bold text-brand-action">{plan.remainingVerses.toLocaleString("id-ID")} ayat</dd>
              </div>
              <div>
                <dt className="text-sm text-text-muted">Target harian</dt>
                <dd className="text-xl font-bold text-brand-action">{plan.versesPerDay.toLocaleString("id-ID")} ayat / hari</dd>
              </div>
            </dl>
            <div className="mt-3 space-y-1 text-sm">
              {draft.mode === "DATE" ? (
                <>
                  <p className="font-bold">Target tanggal khatam tetap sama.</p>
                  <p className="text-text-muted">
                    Berdasarkan rentang {formatDateId(plan.startDate, "short")} – {formatDateId(plan.targetDate, "short")} ({plan.durationDays.toLocaleString("id-ID")} hari)
                    {choice === "RESUME" ? ` dengan ${plan.baselineVersesRead.toLocaleString("id-ID")} ayat yang sudah dibaca.` : "."}
                  </p>
                  {choice === "RESUME" && plan.versesPerDay !== basePlan.versesPerDay && (
                    <p className="text-text-muted">Sebelumnya {basePlan.versesPerDay.toLocaleString("id-ID")} ayat / hari dari awal.</p>
                  )}
                </>
              ) : (
                <>
                  <p className="font-bold">
                    Target harian tetap {plan.versesPerDay.toLocaleString("id-ID")} ayat. Kamu akan khatam dalam {plan.durationDays.toLocaleString("id-ID")} hari
                    {months ? ` (± ${formatMonths(months)} bulan)` : ""}.
                  </p>
                  <p className="text-text-muted">Perkiraan selesai {formatDateId(plan.targetDate)}.</p>
                  {choice === "RESUME" && plan.durationDays !== basePlan.durationDays && (
                    <p className="text-text-muted">Sebelumnya {basePlan.durationDays.toLocaleString("id-ID")} hari dari awal.</p>
                  )}
                </>
              )}
              {choice === "RESUME" && <p className="text-text-muted">Sudah dibaca: {floorPercent(plan.baselineVersesRead)}% dari 6.236 ayat.</p>}
            </div>
          </div>
        )}
      </div>
    </SetupShell>
  );
}
