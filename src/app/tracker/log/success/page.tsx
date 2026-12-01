"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Loading } from "@/components/ui/Loading";
import { TrackerShell } from "@/components/tracker/TrackerShell";
import { api, fmt } from "@/lib/client/api";
import { formatDateId } from "@/lib/khatam/dates";
import { formatPosition } from "@/lib/quran/position";
import type { LogDTO, ProgressDTO } from "@/lib/server/tracker";

export default function LogSuccess() {
  const router = useRouter();
  const [data, setData] = useState<{ log: LogDTO; progress: ProgressDTO } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let alive = true;
    api<{ log: LogDTO; progress: ProgressDTO }>("/api/tracker/logs/latest-receipt").then((r) => {
      if (!alive) return;
      if (r.status === 401) return router.replace("/");
      if (r.status === 404) return router.replace("/tracker"); // no fabricated success on a direct visit
      if (r.ok && r.data) {
        setData(r.data);
        setState("ready");
      } else setState("error");
    });
    return () => {
      alive = false;
    };
  }, [router]);

  if (state === "loading") return <TrackerShell><Loading /></TrackerShell>;
  if (state === "error" || !data) {
    return (
      <TrackerShell>
        <p className="mt-20 text-center">Gagal memuat. <Link href="/tracker" className="underline">Kembali ke tracker</Link></p>
      </TrackerShell>
    );
  }
  const { log, progress: p } = data;
  const s = p.snapshot;
  const done = s.completed;

  return (
    <TrackerShell>
      <div className="text-center">
        <CheckCircle2 aria-hidden className="pop mx-auto size-16 text-brand" />
        <h1 className="mt-3 text-3xl font-bold">{done ? "Alhamdulillah, kamu telah khatam!" : "Alhamdulillah!"}</h1>
        <p className="mt-1 text-lg font-bold text-brand">{done ? "Perjalanan khatam kamu selesai." : "Bacaan kamu berhasil dicatat."}</p>
      </div>

      <section aria-label="Ringkasan bacaan" className="on-light rise mt-6 rounded-2xl bg-surface-light p-4 text-text-dark">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="col-span-2"><dt className="text-text-muted">Tercatat</dt><dd className="text-lg font-bold text-brand-action" data-testid="saved-position">{formatPosition(log.current)}</dd></div>
          <div><dt className="text-text-muted">Ayat ditambahkan</dt><dd className="font-bold">+{fmt(log.deltaVerses)} ayat</dd></div>
          <div><dt className="text-text-muted">Progres</dt><dd className="font-bold" data-testid="saved-percent">{done ? "100" : String(s.percent).replace(".", ",")}%</dd></div>
          <div><dt className="text-text-muted">Total dibaca</dt><dd className="font-bold">{fmt(p.current.versesRead)} / 6.236</dd></div>
          <div><dt className="text-text-muted">Sisa</dt><dd className="font-bold" data-testid="saved-remaining">{fmt(s.remainingVerses)} ayat</dd></div>
          {done ? (
            <div className="col-span-2"><dt className="text-text-muted">Tanggal selesai</dt><dd className="font-bold">{p.completedAt ? formatDateId(p.completedAt.slice(0, 10)) : "—"}</dd></div>
          ) : (
            <>
              <div><dt className="text-text-muted">Target harian</dt><dd className="font-bold">{fmt(s.currentDailyTarget ?? s.suggestedDailyTarget ?? p.plannedDailyTarget)} ayat</dd></div>
              <div><dt className="text-text-muted">Estimasi selesai</dt><dd className="font-bold">{s.projectedFinishDate ? formatDateId(s.projectedFinishDate, "short") : "—"}</dd></div>
            </>
          )}
        </dl>
      </section>

      <div className="mt-6 space-y-3">
        <Link href="/tracker" className="press inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-action text-base font-bold text-white hover:bg-brand-action-hover active:bg-brand-action-active">
          Kembali ke Tracker
        </Link>
        {done && (
          <Link href="/setup" className="press inline-flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-brand text-base font-bold text-brand hover:bg-brand/10 active:bg-brand/20">
            Mulai perjalanan baru
          </Link>
        )}
      </div>
    </TrackerShell>
  );
}
