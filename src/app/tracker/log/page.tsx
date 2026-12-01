"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Mic, MicOff, Info } from "lucide-react";
import { Loading } from "@/components/ui/Loading";
import { TrackerShell } from "@/components/tracker/TrackerShell";
import { useProgress } from "@/components/tracker/useProgress";
import { SurahCombobox } from "@/components/quran/SurahCombobox";
import { Button } from "@/components/ui/Button";
import { api, fmt, newKey } from "@/lib/client/api";
import { formatDateId } from "@/lib/khatam/dates";
import { previewLog, LARGE_JUMP_THRESHOLD } from "@/lib/khatam/tracker";
import { getSurah } from "@/lib/quran/metadata";
import { formatPosition, globalIndex, isValidPosition } from "@/lib/quran/position";
import { parseCommand, type ParseResult } from "@/lib/voice/parse-command";
import { isSpeechSupported, startListening, type VoiceState } from "@/lib/voice/recognition";
import type { ProgressDTO } from "@/lib/server/tracker";

export default function LogPage() {
  const { progress, state, retry, reload } = useProgress();
  const [notice, setNotice] = useState("");
  if (state === "loading") return <TrackerShell><Loading /></TrackerShell>;
  if (state === "error" || !progress) {
    return (
      <TrackerShell>
        <div className="mt-20 text-center">
          <p>Gagal memuat data. Periksa koneksi kamu.</p>
          <button onClick={retry} className="mt-4 min-h-12 rounded-xl bg-brand-action px-6 font-bold hover:bg-brand-action-hover active:bg-brand-action-active">Coba lagi</button>
        </div>
      </TrackerShell>
    );
  }
  return (
    <LogForm
      key={progress.version}
      progress={progress}
      notice={notice}
      onConflict={async (msg) => {
        setNotice(msg);
        await reload();
      }}
    />
  );
}

const VOICE_TEXT: Partial<Record<VoiceState, string>> = {
  permission: "Menunggu izin mikrofon…",
  listening: "Mendengarkan… ucapkan, misalnya “Surat Al-Baqarah 120”.",
  processing: "Memproses…",
  denied: "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser, atau isi manual di bawah.",
  network: "Pengenalan suara membutuhkan koneksi internet. Coba lagi atau isi manual.",
  timeout: "Tidak ada suara yang terdengar. Coba lagi atau isi manual.",
  cancelled: "Dibatalkan.",
  unclear: "Suara belum jelas. Coba lagi atau isi manual.",
};

function describeParse(r: ParseResult): string {
  switch (r.status) {
    case "OK":
      return `Terdengar: ${formatPosition({ surahNumber: r.surahNumber, ayahNumber: r.ayahNumber })}. Periksa hasilnya sebelum menyimpan.`;
    case "INVALID_VERSE":
      return `${getSurah(r.surahNumber)!.name} hanya memiliki ${r.max} ayat. Periksa atau isi manual.`;
    case "INCOMPLETE":
      return r.missing === "AYAH" ? "Nomor ayat belum terdengar. Lengkapi ayat secara manual." : "Nama surat belum terdengar. Pilih surat secara manual.";
    default:
      return "Perintah belum jelas. Coba lagi atau isi manual.";
  }
}

function LogForm({ progress, notice, onConflict }: { progress: ProgressDTO; notice: string; onConflict: (msg: string) => Promise<void> }) {
  const router = useRouter();
  const [surah, setSurah] = useState<number | null>(progress.current.last?.surahNumber ?? null);
  const [ayahText, setAyahText] = useState("");
  const [step, setStep] = useState<"input" | "review">("input");
  const [confirmLarge, setConfirmLarge] = useState(false);
  const [confirmEarly, setConfirmEarly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [voice, setVoice] = useState<VoiceState>("idle");
  const [voiceMsg, setVoiceMsg] = useState("");
  const [heard, setHeard] = useState("");
  const [voiceFill, setVoiceFill] = useState<{ s: number; a: number } | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const micRef = useRef<HTMLButtonElement>(null);
  const keyRef = useRef<{ key: string; payload: string } | null>(null);
  const ids = { ayah: useId(), err: useId(), hint: useId() };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection is client-only
    setSupported(isSpeechSupported());
    if (new URLSearchParams(window.location.search).get("voice") === "1") micRef.current?.focus();
    return () => cancelRef.current?.(); // never record in the background
  }, []);

  const ayah = /^\d+$/.test(ayahText.trim()) ? Number(ayahText.trim()) : null;
  const valid = surah !== null && ayah !== null && isValidPosition(surah, ayah);
  const max = surah ? getSurah(surah)!.verseCount : null;
  const idx = valid ? globalIndex(surah!, ayah!) : null;
  const preview = idx !== null ? previewLog(progress.current.versesRead, idx) : null;
  const s = progress.snapshot;
  const needsLarge = !!preview && preview.kind === "FORWARD" && preview.delta > LARGE_JUMP_THRESHOLD;
  const needsEarly = s.beforeStart;
  const source: "MANUAL" | "VOICE" = voiceFill && voiceFill.s === surah && voiceFill.a === ayah ? "VOICE" : "MANUAL";

  const ayahError = useMemo(() => {
    if (surah && ayahText.trim() !== "" && !valid) return `Masukkan angka bulat antara 1 dan ${max}.`;
    if (preview?.kind === "BACKWARD") return "Posisi ini lebih awal dari bacaan terakhir kamu.";
    return "";
  }, [surah, ayahText, valid, max, preview?.kind]);

  const canReview = valid && preview?.kind === "FORWARD";

  function listen() {
    setError("");
    if (voice === "listening" || voice === "permission") {
      cancelRef.current?.();
      return;
    }
    setHeard("");
    cancelRef.current = startListening({
      onInterim: (t) => setHeard(t),
      onState: (st) => {
        setVoice(st);
        const m = VOICE_TEXT[st];
        if (m) setVoiceMsg(m);
      },
      onTranscript: (alts) => {
        const parsed = alts.map((a) => ({ a, r: parseCommand(a) }));
        const best = parsed.find((p) => p.r.status === "OK") ?? parsed[0];
        if (!best) {
          setVoice("unclear");
          setVoiceMsg(VOICE_TEXT.unclear!);
          return;
        }
        setHeard(best.a);
        setVoiceMsg(describeParse(best.r));
        if (best.r.status === "OK") {
          setVoice("resolved");
          setSurah(best.r.surahNumber);
          setAyahText(String(best.r.ayahNumber));
          setVoiceFill({ s: best.r.surahNumber, a: best.r.ayahNumber });
        } else {
          setVoice("unclear");
          if (best.r.status === "INCOMPLETE" && best.r.surahNumber) setSurah(best.r.surahNumber);
          if (best.r.status === "INCOMPLETE" && best.r.ayahNumber) setAyahText(String(best.r.ayahNumber));
        }
      },
    });
  }

  async function save() {
    if (!canReview || surah === null || ayah === null) return;
    setBusy(true);
    setError("");
    const body = {
      surahNumber: surah,
      ayahNumber: ayah,
      source,
      expectedVersion: progress.version,
      ...(confirmLarge ? { confirmLargeJump: true } : {}),
      ...(confirmEarly ? { confirmEarly: true } : {}),
    };
    const payload = JSON.stringify(body);
    // Same key while the payload is unchanged => a network retry can never double-save.
    if (!keyRef.current || keyRef.current.payload !== payload) keyRef.current = { key: newKey(), payload };
    const r = await api<{ outcome: string; message?: string }>("/api/tracker/logs", { method: "POST", json: body, key: keyRef.current.key });
    setBusy(false);
    if (r.ok) {
      if (r.data?.outcome === "NO_CHANGE") {
        setError("Bacaan ini sudah tercatat.");
        return;
      }
      router.replace("/tracker/log/success");
      return;
    }
    const code = r.error?.code;
    if (r.status === 401) return router.replace("/");
    if (code === "STALE_VERSION" || code === "COMPLETED" || code === "BACKWARD") {
      // Reload the latest persisted state (remounts the form); the user must reconfirm.
      await onConflict(r.error?.message ?? "Data sudah berubah. Tinjau kembali bacaan kamu.");
      return;
    }
    setError(r.error?.message ?? "Gagal menyimpan. Coba lagi.");
  }

  const nextText = progress.current.next ? formatPosition(progress.current.next) : "—";

  if (step === "review" && preview && surah !== null && ayah !== null) {
    return (
      <TrackerShell
        back={<button type="button" aria-label="Ubah bacaan" onClick={() => setStep("input")} className="grid size-11 place-items-center rounded-full hover:bg-white/10 active:bg-white/20"><ArrowLeft aria-hidden className="size-5" /></button>}
        title="Bacaan yang akan dicatat"
        action={
          <>
            <p role="alert" className="mb-2 min-h-5 text-center text-sm font-semibold text-danger" data-testid="log-error">{error}</p>
            <Button onClick={save} arrow={false} loading={busy} disabled={(needsLarge && !confirmLarge) || (needsEarly && !confirmEarly)}>
              {busy ? "Menyimpan…" : "Simpan Bacaan"}
            </Button>
          </>
        }
      >
        <div className="on-light rise rounded-2xl bg-surface-light p-4 text-text-dark">
          <p className="text-sm text-text-muted">Ayat terakhir yang sudah selesai kamu baca</p>
          <p className="mt-1 text-sm">
            {progress.current.last ? formatPosition(progress.current.last) : "Belum ada"} <span aria-hidden>→</span><span className="sr-only">menjadi</span>{" "}
            <strong className="text-lg text-brand-action">{formatPosition({ surahNumber: surah, ayahNumber: ayah })}</strong>
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-text-muted">Ayat baru dicatat</dt><dd className="font-bold">+{fmt(preview.delta)} ayat</dd></div>
            <div><dt className="text-text-muted">Total dibaca</dt><dd className="font-bold">{fmt(preview.resultingRead)} / 6.236</dd></div>
            <div><dt className="text-text-muted">Progres</dt><dd className="font-bold">{String(preview.resultingPercent).replace(".", ",")}%</dd></div>
            <div><dt className="text-text-muted">Sisa</dt><dd className="font-bold">{fmt(preview.resultingRemaining)} ayat</dd></div>
          </dl>
          {preview.completes && <p className="mt-3 rounded-lg bg-white p-3 text-sm font-semibold text-brand-action">Ini adalah ayat terakhir Al-Qur’an. Perjalanan khatam kamu akan selesai.</p>}
        </div>
        {needsLarge && (
          <label className="mt-4 flex cursor-pointer gap-3 rounded-xl border border-white/30 p-3 text-sm transition-colors hover:border-white/60 hover:bg-white/5 active:bg-white/10 has-[:checked]:border-brand has-[:checked]:bg-brand/10">
            <input type="checkbox" checked={confirmLarge} onChange={(e) => setConfirmLarge(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#50a65c]" />
            <span>Saya membaca secara berurutan sampai posisi ini ({fmt(preview.delta)} ayat sekaligus).</span>
          </label>
        )}
        {needsEarly && (
          <label className="mt-4 flex cursor-pointer gap-3 rounded-xl border border-white/30 p-3 text-sm transition-colors hover:border-white/60 hover:bg-white/5 active:bg-white/10 has-[:checked]:border-brand has-[:checked]:bg-brand/10">
            <input type="checkbox" checked={confirmEarly} onChange={(e) => setConfirmEarly(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#50a65c]" />
            <span>Tanggal mulai ({formatDateId(progress.startDate)}) belum tiba. Saya ingin mencatat bacaan lebih awal; tanggal mulai rencana tidak berubah.</span>
          </label>
        )}
        <p className="mt-4 flex gap-2 text-xs text-text-soft"><Info aria-hidden className="mt-0.5 size-4 shrink-0" />Pencatatan tidak bisa diubah atau dihapus pada versi ini. Pastikan posisinya benar.</p>
      </TrackerShell>
    );
  }

  const listening = voice === "listening" || voice === "permission";
  return (
    <TrackerShell
      back={<Link href="/tracker" aria-label="Kembali ke tracker" className="grid size-11 place-items-center rounded-full hover:bg-white/10 active:bg-white/20"><ArrowLeft aria-hidden className="size-5" /></Link>}
      title="Catat bacaan terakhir"
      action={<Button disabled={!canReview} onClick={() => setStep("review")} arrow={false}>Tinjau Bacaan</Button>}
    >
      {notice && <p role="status" data-testid="conflict-notice" className="mb-4 rounded-xl bg-white/10 p-3 text-center text-sm">{notice}</p>}
      <p className="text-center text-sm text-text-soft">
        Bacaan terakhir: <strong className="text-white">{progress.current.last ? formatPosition(progress.current.last) : "belum ada"}</strong> · Berikutnya: {nextText}
      </p>

      <section aria-labelledby="voice-title" className="mt-6 rounded-2xl border border-white/20 p-4">
        <h2 id="voice-title" className="font-bold">Catat dengan suara</h2>
        <button
          ref={micRef}
          type="button"
          onClick={listen}
          disabled={supported !== true}
          aria-pressed={listening}
          className={`relative mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 font-bold ${listening ? "ping-ring border-danger text-danger" : "border-brand text-brand"} hover:bg-white/5 active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50`}
        >
          {listening ? <MicOff aria-hidden className="size-5" /> : <Mic aria-hidden className="size-5" />}
          {listening ? "Batalkan" : "Ucapkan surat dan ayat terakhir"}
        </button>
        <p className="mt-2 text-xs text-text-soft">Contoh: “Surat Al-Baqarah 120”.</p>
        {supported === false && (
          <p role="status" className="mt-2 text-sm text-text-soft">Pengenalan suara tidak didukung di browser ini. Gunakan input manual di bawah.</p>
        )}
        <p role="status" aria-live="polite" data-testid="voice-status" className="mt-2 min-h-5 text-sm">{voiceMsg}</p>
        {heard && <p className="text-xs text-text-soft" data-testid="voice-heard">Teks yang terdengar: “{heard}”</p>}
        <p className="mt-2 text-xs text-text-soft">Pengenalan suara memakai layanan browser kamu dan dapat mengirim audio ke penyedia layanan suara browser. Khatamku tidak menerima atau menyimpan audio.</p>
      </section>

      <section aria-label="Input manual" className="mt-6 space-y-4">
        <div className="grid grid-cols-[1.5fr_1fr] gap-3">
          <SurahCombobox label="Surat terakhir dibaca" value={surah} onChange={(n) => { setSurah(n); setAyahText(""); }} />
          <div>
            <label htmlFor={ids.ayah} className="mb-2 block text-sm">Ayat terakhir dibaca</label>
            <input
              id={ids.ayah}
              inputMode="numeric"
              autoComplete="off"
              disabled={!surah}
              value={ayahText}
              onChange={(e) => setAyahText(e.target.value)}
              aria-invalid={!!ayahError}
              aria-describedby={`${ids.hint} ${ids.err}`}
              className="on-light field min-h-12 w-full rounded-xl bg-white px-4 text-lg text-text-dark placeholder:text-text-muted/70 disabled:opacity-60"
            />
            <p id={ids.hint} className="mt-1 text-xs text-text-soft">{max ? `Ayat 1–${max}` : "Pilih surat dulu"}</p>
          </div>
        </div>
        <p id={ids.err} role="alert" aria-live="polite" data-testid="input-error" className="min-h-5 text-sm font-semibold text-danger">{ayahError}</p>
        {preview?.kind === "SAME" && <p role="status" className="rounded-xl bg-white/10 p-3 text-sm">Bacaan ini sudah tercatat.</p>}
        <p className="flex gap-2 text-sm text-text-soft"><Info aria-hidden className="mt-0.5 size-4 shrink-0" />Masukkan ayat terakhir yang <strong>sudah selesai</strong> kamu baca. Ayat sebelumnya dianggap sudah terbaca berurutan.</p>
      </section>
    </TrackerShell>
  );
}
