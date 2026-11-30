import { cookies } from "next/headers";
import { env } from "./env";
import { hmac, randomToken, safeEqual, sha256 } from "./crypto";

const COOKIE = "kh_sid";
const MAX_AGE = 60 * 60 * 24 * 7;

function sign(id: string) {
  return `${id}.${hmac(`sid:${id}`)}`;
}

function verify(value: string | undefined): string | null {
  if (!value) return null;
  const idx = value.lastIndexOf(".");
  if (idx < 1) return null;
  const id = value.slice(0, idx);
  return safeEqual(value, sign(id)) ? id : null;
}

/** Returns the digest bound to receipts, or null when the browser has no valid creation session. */
export async function getSessionDigest(): Promise<string | null> {
  const jar = await cookies();
  const id = verify(jar.get(COOKIE)?.value);
  return id ? sha256(`session:${id}`) : null;
}

/** Initialises (or reuses) the anonymous creation session cookie. */
export async function ensureSession(): Promise<string> {
  const jar = await cookies();
  let id = verify(jar.get(COOKIE)?.value);
  if (!id) {
    id = randomToken(32);
    jar.set(COOKIE, sign(id), {
      httpOnly: true,
      secure: env.isProd,
      sameSite: "lax",
      path: "/",
      maxAge: MAX_AGE,
    });
  }
  return sha256(`session:${id}`);
}
