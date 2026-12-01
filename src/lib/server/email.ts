import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Resend } from "resend";
import { env } from "./env";
import { sha256 } from "./crypto";

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Stable per outbox row so provider-side dedupe protects against double sends. */
  idempotencyKey: string;
  /** Contains a secret (e.g. OTP). The dev adapter must not persist it in production mode. */
  sensitive?: boolean;
}

export type SendResult =
  | { ok: true; messageId: string | null; sent: boolean }
  | { ok: false; code: string; permanent: boolean; recipientRejected?: boolean };

export interface EmailProvider {
  readonly name: "resend" | "dev" | string;
  /** false when the adapter does not really deliver (dev / tests). */
  readonly delivers: boolean;
  send(email: OutgoingEmail): Promise<SendResult>;
}

const SEND_TIMEOUT_MS = 10_000;

export class ResendProvider implements EmailProvider {
  readonly name = "resend";
  readonly delivers = true;
  private client: Resend;
  constructor(apiKey: string) {
    this.client = new Resend(apiKey);
  }
  async send(email: OutgoingEmail): Promise<SendResult> {
    const from = env.emailFrom;
    if (!from) return { ok: false, code: "EMAIL_FROM_MISSING", permanent: true };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), SEND_TIMEOUT_MS);
    try {
      const { data, error } = await Promise.race([
        this.client.emails.send(
          { from, to: email.to, subject: email.subject, html: email.html, text: email.text },
          { idempotencyKey: email.idempotencyKey },
        ),
        new Promise<never>((_, rej) => ctrl.signal.addEventListener("abort", () => rej(new Error("TIMEOUT")))),
      ]);
      if (error) {
        const status = (error as { statusCode?: number | null }).statusCode ?? 0;
        const name = String((error as { name?: string }).name ?? "unknown");
        const rejected = /invalid_to|invalid_email/i.test(name);
        const transient = status === 429 || status >= 500 || status === 0 || name === "concurrent_idempotent_requests";
        return { ok: false, code: `RESEND_${name}`.slice(0, 60), permanent: !transient, recipientRejected: rejected };
      }
      return { ok: true, messageId: data?.id ?? null, sent: true };
    } catch (e) {
      return { ok: false, code: (e as Error).message === "TIMEOUT" ? "TIMEOUT" : "NETWORK", permanent: false };
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Development adapter: writes sanitized artifacts, NEVER sends. */
export class DevProvider implements EmailProvider {
  readonly name = "dev";
  readonly delivers = false;
  async send(email: OutgoingEmail): Promise<SendResult> {
    const dir = path.join(process.cwd(), ".dev-emails");
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `${Date.now()}-${sha256(email.to).slice(0, 8)}.txt`);
    // Never write secrets (OTP codes) to disk when running a production build.
    // DEV_EMAIL_ALLOW_SECRETS=1 is a TEST-ONLY escape hatch (used by the e2e suite against `next start`).
    const redact = email.sensitive && process.env.NODE_ENV === "production" && process.env.DEV_EMAIL_ALLOW_SECRETS !== "1";
    const body = redact ? "[redacted: sensitive content]" : email.text;
    await writeFile(file, `*** NOT SENT (development adapter) ***\nTo: ${email.to}\nSubject: ${email.subject}\n\n${body}`);
    return { ok: true, messageId: null, sent: false };
  }
}

let override: EmailProvider | null = null;
/** Test seam: inject a fake provider in automated tests only. */
export function setEmailProviderForTests(p: EmailProvider | null) {
  override = p;
}

export function getEmailProvider(): EmailProvider {
  if (override) return override;
  const choice = process.env.EMAIL_PROVIDER || (process.env.RESEND_API_KEY ? "resend" : "dev");
  if (choice === "resend") {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error("EMAIL_PROVIDER=resend requires RESEND_API_KEY");
    return new ResendProvider(key);
  }
  return new DevProvider();
}
