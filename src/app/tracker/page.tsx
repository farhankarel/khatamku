"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Copy, LogOut, Mic, PenLine } from "lucide-react";
import { Loading } from "@/components/ui/Loading";
import { TrackerShell } from "@/components/tracker/TrackerShell";
import { useProgress } from "@/components/tracker/useProgress";
import { useToast } from "@/components/ui/Toast";
import { clearHint } from "@/components/landing/TrackerEntry";
import { api, fmt, formatDateTime } from "@/lib/client/api";
import { formatDateId } from "@/lib/khatam/dates";
import { formatPosition } from "@/lib/quran/position";
import type { LogDTO } from "@/lib/server/tracker";

export default function Dashboard() {
  const router = useRouter();
  const { progress: p, state, retry } = useProgress();
  const [logs, setLogs] = useState<LogDTO[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [logsState, setLogsState] = useState<"loading" | "ready" | "error">("loading");
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const version = p?.version;

  const loadLogs = useCallback(async (c: string | null, append: boolean) => {
    const r = await api<{ items: LogDTO[]; nextCursor: string | null }>(`/api/tracker/logs${c ? `?cursor=${encodeURIComponent(c)}` : ""}`);
    if (r.ok && r.data) {
      setLogs((prev) => (append ? [...prev, ...r.data!.items] : r.data!.items));
      setCursor(r.data.nextCursor);
      setLogsState("ready");
    } else setLogsState("error");
  }, []);

  useEffect(() => {
    if (version === undefined) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload history whenever the persisted version changes
    void loadLogs(null, false);
  }, [version, loadLogs]);

  async function leave(forget: boolean) {
    await api("/api/tracker/logout", { method: "POST" });
    if (forget) clearHint();
    router.replace("/");
  }

  if (state === "loading") return <TrackerShell><Loading /></TrackerShell>;
  if (state === "error" || !p) {
    return (
      <TrackerShell>
        <div className="mt-20 text-center">
          <p>Gagal memuat tracker. Periksa koneksi kamu.</p>
          <button onClick={retry} className="mt-4 min-h-12 rounded-xl bg-brand-action px-6 font-bold hover:bg-brand-action-hover active:bg-brand-action-active">
            Coba lagi
          </button>
        </div>
      </TrackerShell>
    );
  }

  const s = p.snapshot;
  const completed = s.completed;
  const statusLabel = { PLANNED: "Direncanakan", ACTIVE: "Berjalan", COMPLETED: "Selesai" }[s.status];

  return (
    <TrackerShell>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg">Assalamu’alaikum, <strong className="break-all">{p.displayName}</strong></p>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(p.khatamId);
                toast.show("Khatam ID berhasil disalin");
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              } catch {
                toast.show("Gagal menyalin.");
              }
            }}
            aria-label={`Salin Khatam ID ${p.khatamId}`}
            className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 px-4 text-sm font-semibold hover:border-white/60 hover:bg-white/5 active:bg-white/10"
          >
            {p.khatamId} {copied ? <Check aria-hidden className="pop size-4 text-brand" /> : <Copy aria-hidden className="size-4" />}
          </button>
        </div>
        <div className="relative">
          <button type="button" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)} className="grid size-11 place-items-center rounded-full hover:bg-white/10 active:bg-white/20" aria-label="Menu">
            <LogOut aria-hidden className="size-5" />
          </button>
          {menu && (
            <div role="menu" className="on-light toast-in absolute right-0 z-20 w-56 rounded-xl bg-white p-1 text-sm text-text-dark shadow-xl">
              <button role="menuitem" onClick={() => leave(false)} className="min-h-11 w-full rounded-lg px-3 text-left hover:bg-surface-light active:bg-brand/20">Keluar</button>
              <button role="menuitem" onClick={() => leave(true)} className="min-h-11 w-full rounded-lg px-3 text-left hover:bg-surface-light active:bg-brand/20">Hapus histori perangkat</button>
            </div>
          )}
        </div>
      </div>

      {completed ? (
        <section aria-labelledby="done" className="on-light mt-6 rounded-2xl bg-surface-light p-5 text-center text-text-dark">
          <CheckCircle2 aria-hidden className="mx-auto size-10 text-brand-action" />
          <h2 id="done" className="mt-2 text-xl font-bold text-brand-action">Alhamdulillah, kamu telah khatam!</h2>
          <p className="mt-1 text-sm text-text-muted">Selesai pada {p.completedAt ? formatDateId(p.completedAt.slice(0, 10)) : "—"} · 6.236 dari 6.236 ayat</p>
          <Link href="/setup" className="press mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-action font-bold text-white hover:bg-brand-action-hover active:bg-brand-action-active">
            Mulai perjalanan baru
          </Link>
        </section>
      ) : null}

      <section aria-labelledby="journey" className="on-light mt-5 rounded-2xl bg-surface-light p-4 text-text-dark">
        <div className="flex items-center justify-between gap-2">
          <h2 id="journey" className="font-bold">Perjalanan khatam kamu</h2>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-action">{statusLabel}</span>
        </div>
        <div className="mt-3 flex items-end justify-between">
          <p className="text-3xl font-bold text-brand-action">{String(s.percent).replace(".", ",")}%</p>
          <p className="text-sm text-text-muted">{fmt(p.current.versesRead)} / 6.236 ayat</p>
        </div>
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.percent} aria-label="Progres khatam" className="mt-2 h-3 overflow-hidden rounded-full bg-white">
          <div className="bar-grow h-full rounded-full bg-brand-action" style={{ width: `${s.percent}%` }} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <Item label="Sisa ayat" value={`${fmt(s.remainingVerses)} ayat`} />
          <Item label="Bacaan terakhir" value={p.current.last ? formatPosition(p.current.last) : "Belum ada bacaan yang dicatat"} />
          <Item label="Berikutnya" value={p.current.next ? formatPosition(p.current.next) : "Selesai"} />
          <Item label="Mulai" value={formatDateId(p.startDate, "short")} />
        </dl>
        {s.overdue && <p className="mt-3 rounded-lg bg-white p-3 text-sm">Tanggal target telah berlalu. Kamu tetap bisa melanjutkan bacaan.</p>}
        {s.beforeStart && !completed && <p className="mt-3 rounded-lg bg-white p-3 text-sm">Perjalanan ini direncanakan mulai {formatDateId(p.startDate)}. Kamu boleh mencatat lebih awal bila sudah membaca.</p>}
      </section>

      {!completed && (
        <section aria-labelledby="target" className="on-light mt-4 rounded-2xl bg-surface-light p-4 text-text-dark">
          <h2 id="target" className="font-bold">Target bacaan</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <Item
              label={s.overdue ? "Rutinitas awal" : "Target harian"}
              value={`${fmt((s.currentDailyTarget ?? s.suggestedDailyTarget ?? p.plannedDailyTarget))} ayat / hari`}
            />
            <Item label="Dibaca hari ini" value={`${fmt(s.todayRead)} ayat`} />
            <Item label="Sisa target hari ini" value={s.todayRemaining === null ? "Belum dimulai" : `${fmt(s.todayRemaining)} ayat`} />
            {p.mode === "DATE" ? (
              <>
                <Item label="Target tanggal" value={formatDateId(p.targetDate, "short")} />
                <Item label={s.overdue ? "Estimasi jika mengikuti target awal" : "Estimasi selesai"} value={s.projectedFinishDate ? formatDateId(s.projectedFinishDate, "short") : "—"} />
              </>
            ) : (
              <>
                <Item label="Estimasi awal" value={formatDateId(p.targetDate, "short")} />
                <Item label="Estimasi selesai terbaru" value={s.projectedFinishDate ? formatDateId(s.projectedFinishDate, "short") : "—"} />
              </>
            )}
          </dl>
          <p className="mt-3 text-xs text-text-muted">Estimasi mengikuti target harian dan bukan prediksi kebiasaan membaca kamu.</p>
        </section>
      )}

      {!completed && (
        <div className="mt-5 space-y-3">
          <Link href="/tracker/log" className="press inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-action text-base font-bold text-white hover:bg-brand-action-hover active:bg-brand-action-active">
            <PenLine aria-hidden className="size-5" /> Catat Bacaan
          </Link>
          <Link href="/tracker/log?voice=1" className="press inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-brand text-base font-bold text-brand hover:bg-brand/10 active:bg-brand/20">
            <Mic aria-hidden className="size-5" /> Catat dengan suara
          </Link>
        </div>
      )}

      <section aria-labelledby="history" className="mt-8">
        <h2 id="history" className="mb-3 text-lg font-bold">Riwayat bacaan</h2>
        {logsState === "loading" && <p className="text-text-soft">Memuat riwayat…</p>}
        {logsState === "error" && (
          <p className="text-danger">
            Gagal memuat riwayat.{" "}
            <button className="underline" onClick={() => void loadLogs(null, false)}>Coba lagi</button>
          </p>
        )}
        {logsState === "ready" && logs.length === 0 && <p className="text-text-soft">Belum ada bacaan yang dicatat.</p>}
        <ol className="space-y-2">
          {logs.map((l) => (
            <li key={l.id} className="on-light rise rounded-xl bg-white p-3 text-text-dark">
              <p className="text-xs text-text-muted">{formatDateTime(l.recordedAt)}</p>
              <p className="font-semibold">
                {l.previous ? formatPosition(l.previous) : "Awal"} → {formatPosition(l.current)}
              </p>
              <p className="text-sm text-brand-action">+{fmt(l.deltaVerses)} ayat</p>
            </li>
          ))}
          {p.baseline.versesRead > 0 && logsState === "ready" && !cursor && (
            <li className="rounded-xl border border-white/30 p-3 text-sm">
              <p className="font-semibold">Bacaan sebelum memulai tracker</p>
              <p className="text-text-soft">{formatPosition(p.baseline.position)} · {fmt(p.baseline.versesRead)} ayat (tidak dihitung sebagai bacaan hari ini)</p>
            </li>
          )}
        </ol>
        {cursor && (
          <button onClick={() => void loadLogs(cursor, true)} className="mt-3 min-h-11 w-full rounded-xl border border-white/30 font-semibold hover:bg-white/5 active:bg-white/10">
            Muat lebih banyak
          </button>
        )}
      </section>
      {toast.node}
    </TrackerShell>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-text-muted">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}
