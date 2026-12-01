"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, IdCard, Loader2 } from "lucide-react";
import { ID_EXAMPLE, normalizeKhatamId } from "@/lib/khatam/id";

const HINT_KEY = "khatamku:last-id"; // the ONLY thing kept in localStorage: an opt-in canonical ID (public reference)
export const ACCESS_KEY = "khatamku:access"; // sessionStorage handoff to /tracker/access (never in the URL)

export function readHint(): string | null {
  try {
    const v = localStorage.getItem(HINT_KEY);
    return v && normalizeKhatamId(v) ? v : null;
  } catch {
    return null;
  }
}
export function writeHint(id: string) {
  try {
    localStorage.setItem(HINT_KEY, id);
  } catch {
    /* storage unavailable */
  }
}
export function clearHint() {
  try {
    localStorage.removeItem(HINT_KEY);
  } catch {
    /* ignore */
  }
}

export function TrackerEntry() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [remember, setRemember] = useState(false); // opt-in, default off
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [hasDeviceData, setHasDeviceData] = useState(false);
  const [cleared, setCleared] = useState(false);
  const ids = { input: useId(), err: useId() };

  // Prefill (never auto-submit): remembered hint first, otherwise the ID the server session already authorizes.
  useEffect(() => {
    let alive = true;
    const hint = readHint();
    if (hint) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate remembered ID after mount
      setValue((v) => v || hint);
      setHasDeviceData(true);
      setRemember(true);
    }
    fetch("/api/tracker/session", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.authorized && d.khatamId) {
          setValue((v) => v || d.khatamId);
          setHasDeviceData(true);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const id = normalizeKhatamId(value);
    if (!id) {
      setError(`Format Khatam ID tidak valid. Contoh: ${ID_EXAMPLE}.`);
      return;
    }
    setValue(id);
    setBusy(true);
    try {
      const res = await fetch("/api/tracker/access/request", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ khatamId: id, remember }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message ?? "Terjadi gangguan. Coba lagi.");
        return;
      }
      if (data.status === "AUTHORIZED") {
        if (remember) writeHint(id);
        router.push("/tracker");
      } else {
        try {
          sessionStorage.setItem(ACCESS_KEY, JSON.stringify({ id, remember }));
        } catch {
          /* ignore */
        }
        router.push("/tracker/access");
      }
    } catch {
      setError("Koneksi bermasalah. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function forget() {
    clearHint();
    setValue("");
    setRemember(false);
    setHasDeviceData(false);
    setCleared(true);
    try {
      await fetch("/api/tracker/logout", { method: "POST", credentials: "same-origin" });
    } catch {
      /* ignore */
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-8 w-full border-t border-white/20 pt-8" aria-labelledby="has-id-title">
      <h2 id="has-id-title" className="text-xl font-bold">
        Sudah punya Khatam ID?
      </h2>
      <label htmlFor={ids.input} className="sr-only">
        Khatam ID
      </label>
      <div className="on-light relative mt-4">
        <IdCard aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-dark" />
        <input
          id={ids.input}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="KH-XXXX-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          aria-invalid={!!error}
          aria-describedby={error ? ids.err : undefined}
          className="field min-h-12 w-full rounded-xl bg-white pl-12 pr-4 text-lg text-text-dark placeholder:text-text-muted/70"
        />
      </div>
      <p id={ids.err} role="alert" key={error} className={`mt-2 min-h-5 text-sm font-semibold text-danger ${error ? "rise" : ""}`}>
        {error}
      </p>
      <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-text-soft">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-5 cursor-pointer accent-[#50a65c] transition-transform duration-100 active:scale-90" />
        Ingat di perangkat ini
      </label>
      <button
        type="submit"
        disabled={busy}
        className="group mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-brand px-6 text-base font-bold text-brand hover:bg-brand/10 active:bg-brand/20 disabled:cursor-progress disabled:opacity-70"
      >
        Masuk ke Tracker
        {busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <ArrowRight aria-hidden className="size-5 transition-transform duration-150 group-hover:translate-x-0.5" />}
      </button>
      <p className="mt-2 text-sm text-text-soft">Lanjutkan perjalanan khatam kamu.</p>
      {hasDeviceData && (
        <button type="button" onClick={forget} className="mt-2 min-h-11 rounded-lg px-1 text-sm text-text-soft underline underline-offset-4 hover:text-white active:text-white/70">
          Hapus histori perangkat
        </button>
      )}
      <p role="status" className="sr-only">
        {cleared ? "Histori perangkat dihapus" : ""}
      </p>
    </form>
  );
}
