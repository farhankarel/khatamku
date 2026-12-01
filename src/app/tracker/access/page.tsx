"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TrackerShell } from "@/components/tracker/TrackerShell";
import { Button } from "@/components/ui/Button";
import { ACCESS_KEY, writeHint } from "@/components/landing/TrackerEntry";
import { api } from "@/lib/client/api";
import { emailSchema } from "@/lib/khatam/validation";

interface Handoff {
  id: string;
  remember: boolean;
}

export default function TrackerAccess() {
  const router = useRouter();
  const [handoff, setHandoff] = useState<Handoff | null | undefined>(undefined);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(ACCESS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read one-off handoff from sessionStorage
      setHandoff(raw ? (JSON.parse(raw) as Handoff) : null);
    } catch {
      setHandoff(null);
    }
  }, []);
  useEffect(() => {
    if (handoff === null) router.replace("/");
  }, [handoff, router]);
  if (!handoff) return null;
  return <AccessForm handoff={handoff} />;
}

function AccessForm({ handoff }: { handoff: Handoff }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const ids = { email: useId(), code: useId(), err: useId() };

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const emailOk = emailSchema.safeParse(email).success;

  async function sendCode() {
    setError("");
    setInfo("");
    if (!emailOk) {
      setError("Format email tidak valid.");
      return;
    }
    setBusy(true);
    const r = await api<{ status: string; challengeId?: string; resendAfterSeconds?: number }>("/api/tracker/access/request", { method: "POST", json: { khatamId: handoff.id, email } });
    setBusy(false);
    if (!r.ok) {
      setError(r.error?.message ?? "Gagal mengirim kode.");
      return;
    }
    if (r.data?.status === "AUTHORIZED") {
      router.replace("/tracker");
      return;
    }
    if (r.data?.status === "CHALLENGE" && r.data.challengeId) {
      setChallenge(r.data.challengeId);
      setCooldown(r.data.resendAfterSeconds ?? 60);
      setCode("");
      setInfo("Jika data cocok, kode 6 digit sudah dikirim ke email kamu. Periksa juga folder spam.");
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(code) || !challenge) {
      setError("Masukkan 6 digit kode.");
      return;
    }
    setBusy(true);
    const r = await api<{ ok: boolean; khatamId: string }>("/api/tracker/access/verify", { method: "POST", json: { challengeId: challenge, code, remember: handoff.remember } });
    setBusy(false);
    if (!r.ok) {
      setError(r.error?.message ?? "Verifikasi gagal.");
      return;
    }
    if (handoff.remember && r.data?.khatamId) writeHint(r.data.khatamId);
    try {
      sessionStorage.removeItem(ACCESS_KEY);
    } catch {
      /* ignore */
    }
    router.replace("/tracker");
  }

  return (
    <TrackerShell
      back={
        <button
          type="button"
          aria-label={challenge ? "Ubah email" : "Kembali"}
          onClick={() => (challenge ? (setChallenge(null), setError(""), setInfo("")) : router.push("/"))}
          className="grid size-11 place-items-center rounded-full hover:bg-white/10 active:bg-white/20"
        >
          <ArrowLeft aria-hidden className="size-5" />
        </button>
      }
      title="Verifikasi akses tracker"
    >
      <p className="text-center text-text-soft">Masukkan email yang kamu gunakan saat membuat Khatam ID.</p>
      <p className="mt-2 text-center text-sm text-text-soft">Khatam ID: <strong className="text-white">{handoff.id}</strong></p>

      {!challenge ? (
        <form
          className="mt-8"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void sendCode();
          }}
        >
          <label htmlFor={ids.email} className="block text-base font-semibold">Email Aktif</label>
          <input
            id={ids.email}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="khatam@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={ids.err}
            className="on-light field mt-2 min-h-12 w-full rounded-xl bg-white px-4 text-lg text-text-dark placeholder:text-text-muted/70"
          />
          <p id={ids.err} role="alert" className="mt-2 min-h-5 text-sm font-semibold text-danger">{error}</p>
          <Button type="submit" className="mt-4" loading={busy} disabled={!emailOk && !busy}>{busy ? "Mengirim…" : "Kirim Kode"}</Button>
        </form>
      ) : (
        <form className="mt-8" noValidate onSubmit={verify}>
          <p role="status" className="rise mb-4 rounded-xl bg-white/10 p-3 text-sm">{info}</p>
          <label htmlFor={ids.code} className="block text-base font-semibold">Kode verifikasi</label>
          <input
            id={ids.code}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]*"
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            aria-describedby={ids.err}
            className="on-light field mt-2 min-h-14 w-full rounded-xl bg-white px-4 text-center text-2xl tracking-[0.4em] text-text-dark placeholder:text-text-muted/50"
          />
          <p id={ids.err} role="alert" className="mt-2 min-h-5 text-sm font-semibold text-danger">{error}</p>
          <Button type="submit" className="mt-4" arrow={false} loading={busy} disabled={code.length !== 6 && !busy}>{busy ? "Memverifikasi…" : "Verifikasi & Masuk"}</Button>
          <button type="button" disabled={cooldown > 0 || busy} onClick={() => void sendCode()} className="mt-3 min-h-11 w-full rounded-lg text-sm font-semibold text-brand underline-offset-4 hover:bg-white/5 hover:underline active:bg-white/10 disabled:text-white/50 disabled:no-underline disabled:hover:bg-transparent">
            {cooldown > 0 ? `Kirim ulang kode (${cooldown} dtk)` : "Kirim ulang kode"}
          </button>
        </form>
      )}
    </TrackerShell>
  );
}
