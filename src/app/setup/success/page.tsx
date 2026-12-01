"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Check, Clock, Copy, Info, BookOpen } from "lucide-react";
import { ScreenHeader } from "@/components/brand/ScreenHeader";
import { SuccessBook } from "@/components/setup/Illustrations";
import { Button, LinkButton } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { Loading } from "@/components/ui/Loading";
import { useSetup } from "@/components/setup/SetupProvider";
import { formatDateId } from "@/lib/khatam/dates";
import { formatPosition } from "@/lib/quran/position";
import { DEV_EMAIL_COPY, EMAIL_STATUS_COPY } from "@/lib/khatam/email-copy";
import type { ReceiptSummary } from "@/lib/khatam/types";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export default function SuccessStep() {
  const router = useRouter();
  const { clearAll } = useSetup();
  const [r, setR] = useState<ReceiptSummary | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [retrying, setRetrying] = useState(false);
  const [retryMsg, setRetryMsg] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [copied, setCopied] = useState(false);
  const polls = useRef(0);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/khatam/receipt", { credentials: "same-origin", cache: "no-store" });
      if (res.status === 401) {
        router.replace("/");
        return;
      }
      if (!res.ok) throw new Error();
      const data: ReceiptSummary = await res.json();
      setR(data);
      setCooldown(data.retryAfterSeconds);
      setState("ready");
    } catch {
      setState((s) => (s === "ready" ? s : "error"));
    }
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount of the persisted receipt
    void load();
  }, [load]);

  // Bounded polling while the email is still being processed.
  useEffect(() => {
    if (!r || (r.emailStatus !== "PENDING" && r.emailStatus !== "SENDING") || r.emailNotSent) return;
    if (polls.current >= 6) return;
    const t = setTimeout(() => {
      polls.current += 1;
      void load();
    }, 5000);
    return () => clearTimeout(t);
  }, [r, load]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (state === "loading") {
    return <Centered><Loading /></Centered>;
  }
  if (state === "error" || !r) {
    return (
      <Centered>
        <p>Gagal memuat hasil. Periksa koneksi kamu.</p>
        <Button className="mt-4 max-w-xs" arrow={false} onClick={() => { setState("loading"); void load(); }}>
          Coba lagi
        </Button>
      </Centered>
    );
  }

  const p = r.plan;
  const summaryText = `Khatam ID: ${r.khatamId}\nTarget khatam: ${formatDateId(p.targetDate)}\nTarget harian: ${p.versesPerDay} ayat/hari\nEstimasi selesai: ${p.durationDays} hari\nMulai: ${formatDateId(p.startDate)}`;
  const statusCopy = r.emailNotSent ? DEV_EMAIL_COPY : EMAIL_STATUS_COPY[r.emailStatus];

  async function copyId() {
    const ok = await copyText(r!.khatamId);
    toast.show(ok ? "Khatam ID berhasil disalin" : "Gagal menyalin. Salin manual dari layar.");
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  }
  async function save() {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title: "Khatam ID", text: summaryText });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    toast.show((await copyText(summaryText)) ? "Ringkasan disalin. Tempel ke aplikasi catatan kamu." : "Gagal menyalin.");
  }
  async function retry() {
    setRetrying(true);
    setRetryMsg("");
    try {
      const res = await fetch("/api/khatam/email/retry", { method: "POST", credentials: "same-origin" });
      const data = await res.json();
      if (res.ok) {
        setR(data);
        setCooldown(data.retryAfterSeconds);
      } else {
        setRetryMsg(data?.error?.message ?? "Gagal mengirim ulang.");
        if (data?.error?.retryAfterSeconds && res.status === 429) setCooldown(Math.min(data.error.retryAfterSeconds, 3600));
      }
    } catch {
      setRetryMsg("Koneksi bermasalah. Coba lagi.");
    } finally {
      setRetrying(false);
    }
  }

  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[30rem] flex-col overflow-hidden px-6 pb-8">
      <div className="-mx-6">
        <ScreenHeader logoWidth={88} />
      </div>
      <main id="main" className="mt-2 flex-1">
        <SuccessBook className="pop float mx-auto h-24 w-28" />
        <h1 className="mt-2 text-center text-3xl font-bold">Alhamdulillah!</h1>
        <p className="mt-1 text-center text-lg font-bold text-brand">Tracker khatam berhasil dibuat</p>
        <p className="mt-3 text-center text-text-soft">
          Mulai hari ini, setiap bacaan yang kamu catat akan membawamu lebih dekat menuju khatam.
        </p>

        <section aria-labelledby="id-card" className="on-light mt-6 rounded-2xl bg-brand-action p-3 text-white">
          <div className="rounded-xl bg-surface-light p-4 text-center text-text-dark">
            <p role="status" aria-live="polite" className="text-sm text-text-muted">
              {statusCopy}
            </p>
            <h2 id="id-card" className="sr-only">Khatam ID</h2>
            <div className="mt-2 flex items-center justify-center gap-2">
              <p className="text-[clamp(1.1rem,6.2vw,1.75rem)] font-bold tracking-wide text-brand-action" data-testid="khatam-id">
                {r.khatamId}
              </p>
              <button type="button" onClick={copyId} aria-label="Salin Khatam ID" className="grid size-11 place-items-center rounded-full hover:bg-white active:bg-brand/20">
                {copied ? <Check aria-hidden className="pop size-5 text-brand-action" /> : <Copy aria-hidden className="size-5 text-brand-action" />}
              </button>
            </div>
            <p className="mt-2 flex items-start justify-center gap-2 text-left text-sm text-text-muted">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>Simpan Khatam ID agar kamu bisa mengakses perjalanan khatam kamu kapan saja. <strong>Jaga kerahasiaannya</strong>: siapa pun yang memilikinya bisa membuka tracker kamu.</span>
            </p>
            <button
              type="button"
              onClick={save}
              className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg px-3 font-bold text-brand-action underline underline-offset-4 hover:bg-white/70 active:bg-white"
            >
              {canShare ? "Simpan ke Notes" : "Salin untuk disimpan"}
            </button>

            {r.canRetry && (
              <div className="mt-3 border-t border-text-muted/20 pt-3">
                <button
                  type="button"
                  onClick={retry}
                  disabled={retrying || cooldown > 0}
                  className="min-h-11 rounded-xl border-2 border-brand-action px-4 font-bold text-brand-action hover:bg-white active:bg-brand/20 disabled:opacity-50"
                >
                  {retrying ? "Mengirim…" : cooldown > 0 ? `Kirim ulang email (${cooldown} dtk)` : "Kirim ulang email"}
                </button>
                <p role="status" className="mt-2 text-sm font-semibold text-danger-on-light">
                  {retryMsg}
                </p>
              </div>
            )}
          </div>

          <div className="mt-2 rounded-xl bg-white p-4 text-sm text-text-dark">
            <dl className="space-y-1">
              <div className="flex justify-between gap-3"><dt className="text-text-muted">Nama</dt><dd className="font-semibold break-all text-right">{r.displayName}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-text-muted">Email</dt><dd className="font-semibold break-all text-right">{r.email}</dd></div>
            </dl>
          </div>
        </section>

        <section aria-labelledby="plan-title" className="on-light mt-4 rounded-2xl bg-brand-action p-3 text-white">
          <h2 id="plan-title" className="mb-2 text-center font-bold">Rencana Khatam</h2>
          <dl className="grid grid-cols-3 gap-2 rounded-xl bg-white p-3 text-center text-text-dark">
            <Cell icon={<Calendar aria-hidden className="size-5" />} label="Target Khatam" value={formatDateId(p.targetDate, "short")} />
            <Cell icon={<BookOpen aria-hidden className="size-5" />} label="Target Harian" value={`${p.versesPerDay.toLocaleString("id-ID")} ayat/hari`} />
            <Cell icon={<Clock aria-hidden className="size-5" />} label="Estimasi Selesai" value={`${p.durationDays.toLocaleString("id-ID")} hari`} />
          </dl>
          <p className="mt-2 text-center text-xs text-white/90">
            Mulai {formatDateId(p.startDate)}
            {r.baselinePosition ? ` · Bacaan awal: ${formatPosition(r.baselinePosition)} (${p.baselineVersesRead.toLocaleString("id-ID")} ayat)` : " · Mulai dari awal"}
          </p>
        </section>

        <p className="mt-5 text-center text-sm text-text-soft">
          Konsistensi lebih penting daripada banyak di awal. Sedikit demi sedikit, insyaAllah sampai khatam.
        </p>
      </main>

      <div className="mt-6 space-y-3">
        <LinkButton href="/tracker">Mulai Tracking</LinkButton>
        <button
          type="button"
          onClick={() => { clearAll(); router.push("/"); }}
          className="flex min-h-12 w-full items-center justify-center rounded-xl font-bold text-brand hover:bg-white/5 active:bg-white/10"
        >
          
          Kembali ke Beranda
        </button>
      </div>
      {toast.node}
    </div>
  );
}

function Cell({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-brand-action">{icon}</span>
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="text-sm font-bold">{value}</dd>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">{children}</div>;
}
