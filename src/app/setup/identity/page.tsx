"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Info, ShieldCheck } from "lucide-react";
import { SetupShell } from "@/components/setup/SetupShell";
import { useSetup } from "@/components/setup/SetupProvider";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { DEFAULT_DISPLAY_NAME, MAX_NAME_LENGTH } from "@/lib/khatam/constants";
import { formatDateId } from "@/lib/khatam/dates";
import { emailSchema } from "@/lib/khatam/validation";

export default function IdentityStep() {
  const router = useRouter();
  const { ready, draft, plan, identity, setIdentity, clearAll, keyFor } = useSetup();
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<{ message: string; backTo?: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [explainer, setExplainer] = useState(false);
  const done = useRef(false); // set once the journey exists: stop the draft guard from redirecting
  const ids = { name: useId(), email: useId(), emailHelp: useId(), emailErr: useId(), explainer: useId() };

  useEffect(() => {
    if (!ready || done.current) return;
    if (!draft.mode) router.replace("/setup");
    else if (!draft.startPosition) router.replace(draft.mode === "DATE" || draft.mode === "DAILY" ? "/setup/resume" : "/setup");
    else if (!plan) router.replace(draft.mode === "DATE" ? "/setup/date" : "/setup/daily");
  }, [ready, draft.mode, draft.startPosition, plan, router]);

  const emailResult = emailSchema.safeParse(identity.email);
  const emailError = !emailResult.success ? (identity.email.trim() === "" ? "Email wajib diisi." : "Format email tidak valid.") : "";
  const nameTooLong = identity.useCustomName && [...identity.displayName.trim()].length > MAX_NAME_LENGTH;
  const canSubmit = !!plan && !!draft.startPosition && emailResult.success && !nameTooLong && !pending;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!canSubmit || !emailResult.success || !draft.mode) return;
    setPending(true);
    setServerError(null);
    setFieldErrors({});

    const body: Record<string, unknown> = {
      mode: draft.mode,
      startPosition: draft.startPosition,
      useCustomName: identity.useCustomName,
      email: emailResult.data,
      ...(identity.useCustomName && identity.displayName.trim() ? { displayName: identity.displayName.trim() } : {}),
      ...(draft.mode === "DATE" ? { startDate: draft.startDate, targetDate: draft.targetDate } : { versesPerDay: draft.versesPerDay }),
    };
    const payload = JSON.stringify(body);
    const key = keyFor(payload); // same key on retry of same payload => no duplicate journey

    try {
      const s = await fetch("/api/khatam/session", { method: "POST", credentials: "same-origin" });
      if (!s.ok) throw new Error("session");
      const res = await fetch("/api/khatam", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: payload,
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        done.current = true;
        clearAll();
        router.replace("/setup/success");
        return;
      }
      const err = data?.error;
      if (res.status === 400 && err?.fields) {
        setFieldErrors(err.fields);
        const dateProblem = err.fields.startDate || err.fields.targetDate;
        setServerError({
          message: dateProblem ? String(dateProblem) + " Silakan atur ulang tanggal." : err.message,
          backTo: dateProblem ? (draft.mode === "DATE" ? "/setup/date" : "/setup/daily") : undefined,
        });
      } else if (res.status === 429) {
        setServerError({ message: err?.message ?? "Terlalu banyak permintaan. Coba lagi nanti." });
      } else if (res.status === 409) {
        setServerError({ message: err?.message ?? "Terjadi konflik. Muat ulang halaman." });
      } else {
        setServerError({ message: err?.message ?? "Terjadi gangguan. Isian kamu tetap tersimpan, silakan coba lagi." });
      }
    } catch {
      // Ambiguous network outcome: keep inputs; a retry reuses the same idempotency key.
      setServerError({ message: "Koneksi bermasalah. Isian kamu tetap tersimpan — coba lagi, tidak akan membuat ID ganda." });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <SetupShell
        title="Hampir Selesai"
        subtitle="Harap isi data kamu untuk mendapatkan Khatam ID untuk tracker kamu."
        action={
          <div>
            <p className="mb-3 text-center text-xs text-text-soft">
              Email hanya dipakai untuk mengirim Khatam ID, tanpa promosi. Nama tampilan boleh Hamba Allah, tetapi email tetap kami simpan.
            </p>
            <Button type="submit" loading={pending} disabled={!canSubmit && !pending} aria-disabled={!canSubmit}>
              {pending ? "Menyiapkan perjalanan khatam kamu…" : "Lanjutkan"}
            </Button>
          </div>
        }
      >
        <section className="rounded-2xl border border-brand/30 bg-card-dark p-5" aria-labelledby="identity-title">
          <h2 id="identity-title" className="flex items-center gap-2 text-lg font-bold">
            <ShieldCheck aria-hidden className="size-6 text-brand" /> Identitas kamu
          </h2>
          <p className="mt-2 text-text-soft">Tidak perlu membagikan nama asli. Kamu bisa tetap menggunakan Hamba Allah.</p>

          <div className="mt-4 flex items-center justify-between gap-3">
            <span id="toggle-label">Isi nama sendiri</span>
            <button
              type="button"
              role="switch"
              aria-checked={identity.useCustomName}
              aria-labelledby="toggle-label"
              onClick={() => setIdentity({ useCustomName: !identity.useCustomName, displayName: "" })}
              className={`group relative h-8 w-14 shrink-0 rounded-full transition-colors duration-200 hover:brightness-110 ${identity.useCustomName ? "bg-brand" : "bg-white/30"}`}
            >
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all duration-200 group-active:w-7 ${identity.useCustomName ? "left-7 group-active:left-6" : "left-1"}`} />
            </button>
          </div>

          <label htmlFor={ids.name} className="mt-4 block text-sm">
            Nama (Opsional)
          </label>
          {identity.useCustomName ? (
            <>
              <input
                id={ids.name}
                type="text"
                autoComplete="off"
                maxLength={MAX_NAME_LENGTH * 2}
                placeholder="Masukkan nama kamu"
                value={identity.displayName}
                onChange={(e) => setIdentity({ displayName: e.target.value })}
                aria-invalid={nameTooLong}
                className="on-light field mt-2 min-h-12 w-full rounded-xl bg-white px-4 text-lg text-text-dark placeholder:text-text-muted/70"
              />
              <p className={`mt-2 text-sm ${nameTooLong ? "font-semibold text-danger" : "text-text-soft"}`}>
                {nameTooLong ? `Maksimal ${MAX_NAME_LENGTH} karakter.` : "Nama ini akan tampil di tracker kamu."}
              </p>
            </>
          ) : (
            <>
              <input id={ids.name} readOnly value={DEFAULT_DISPLAY_NAME} className="mt-2 min-h-12 w-full rounded-xl bg-white/25 px-4 text-lg text-white/80" />
              <p className="mt-2 text-sm text-text-soft">Diisi otomatis · tidak dapat diedit</p>
            </>
          )}
        </section>

        <div className="mt-8">
          <label htmlFor={ids.email} className="block text-base font-semibold">
            Email Aktif
          </label>
          <div className="mt-1 flex items-center gap-2">
            <p id={ids.emailHelp} className="text-text-soft">
              Khatam ID dikirim ke email ini, jadi kamu bisa menyimpannya dan kembali ke tracker kapan saja.
            </p>
            <button
              type="button"
              onClick={() => setExplainer(true)}
              aria-label="Apa itu Khatam ID?"
              aria-haspopup="dialog"
              className="grid size-11 shrink-0 place-items-center rounded-full text-brand hover:bg-brand/10 active:bg-brand/20"
            >
              <Info aria-hidden className="size-5" />
            </button>
          </div>
          <input
            id={ids.email}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="khatam@email.com"
            value={identity.email}
            onChange={(e) => setIdentity({ email: e.target.value })}
            onBlur={() => setTouched(true)}
            aria-invalid={touched && !!emailError}
            aria-describedby={`${ids.emailHelp} ${ids.emailErr}`}
            className="on-light field min-h-12 w-full rounded-xl bg-white px-4 text-lg text-text-dark placeholder:text-text-muted/70"
          />
          <p id={ids.emailErr} aria-live="polite" className="mt-2 min-h-5 text-sm font-semibold text-danger">
            {(touched && emailError) || fieldErrors.email || ""}
          </p>
        </div>

        <div role="alert" data-testid="form-error" className="mt-2">
          {serverError && (
            <p className="rise rounded-xl border border-danger/50 bg-danger/10 p-3 text-sm text-danger">
              {serverError.message}{" "}
              {serverError.backTo && (
                <Link href={serverError.backTo} className="font-bold underline">
                  Atur ulang
                </Link>
              )}
            </p>
          )}
        </div>
        <p aria-live="polite" className="sr-only">
          {pending ? "Menyiapkan perjalanan khatam kamu…" : ""}
        </p>

        <Sheet open={explainer} onClose={() => setExplainer(false)} title="Khatam ID" titleId={ids.explainer}>
          <p className="text-text-muted">Khatam ID adalah kode acak milik perjalanan khatam kamu, dipakai untuk membuka tracker. Khatam ID asli dibuat setelah kamu menekan “Lanjutkan”. Jaga kerahasiaannya: siapa pun yang memilikinya bisa membuka tracker kamu.</p>
          <div className="my-4 rounded-2xl bg-surface-light p-4 text-center">
            <p className="text-xs font-bold uppercase tracking-wide text-brand-action">Contoh</p>
            <p className="text-[clamp(1.2rem,6vw,1.6rem)] font-bold tracking-wide text-brand-action">KH-7QX4-M2PD-9TRB</p>
          </div>
          {plan && (
            <dl className="mb-4 grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-xl border border-text-muted/20 p-2">
                <dt className="text-text-muted">Target Khatam</dt>
                <dd className="font-bold">{formatDateId(plan.targetDate, "short")}</dd>
              </div>
              <div className="rounded-xl border border-text-muted/20 p-2">
                <dt className="text-text-muted">Target Harian</dt>
                <dd className="font-bold">{plan.versesPerDay} ayat/hari</dd>
              </div>
              <div className="rounded-xl border border-text-muted/20 p-2">
                <dt className="text-text-muted">Estimasi</dt>
                <dd className="font-bold">{plan.durationDays} hari</dd>
              </div>
            </dl>
          )}
          <button type="button" onClick={() => setExplainer(false)} className="min-h-12 w-full rounded-xl bg-brand-action text-base font-bold text-white hover:bg-brand-action-hover">
            Mengerti
          </button>
        </Sheet>
      </SetupShell>
    </form>
  );
}
