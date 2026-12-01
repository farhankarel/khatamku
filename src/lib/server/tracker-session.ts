import { cookies } from "next/headers";
import { db } from "./db";
import { env } from "./env";
import { randomToken, sha256 } from "./crypto";

const COOKIE = "kh_ts";
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // cookie is session-only by default
const REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000; // max when the user opts in

const digestOf = (token: string) => sha256(`tracker-session:${token}`);

export interface TrackerAuth {
  sessionId: string;
  journeyId: string;
  khatamId: string;
}

/** Issues a journey-scoped session (rotating any previous one in this browser). Call from a route handler. */
export async function issueTrackerSession(journeyId: string, opts: { remember?: boolean } = {}): Promise<void> {
  const jar = await cookies();
  const prev = jar.get(COOKIE)?.value;
  if (prev) await db.trackerSession.updateMany({ where: { tokenDigest: digestOf(prev), revokedAt: null }, data: { revokedAt: new Date() } });

  const token = randomToken(32);
  const ttl = opts.remember ? REMEMBER_TTL_MS : DEFAULT_TTL_MS;
  await db.trackerSession.create({ data: { journeyId, tokenDigest: digestOf(token), expiresAt: new Date(Date.now() + ttl) } });
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: "/",
    ...(opts.remember ? { maxAge: Math.floor(ttl / 1000) } : {}),
  });
}

export async function getTrackerAuth(): Promise<TrackerAuth | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token || token.length < 20) return null;
  const s = await db.trackerSession.findUnique({ where: { tokenDigest: digestOf(token) }, include: { journey: { select: { khatamId: true } } } });
  if (!s || s.revokedAt || s.expiresAt < new Date()) return null;
  if (Date.now() - s.lastUsedAt.getTime() > 5 * 60_000) {
    await db.trackerSession.update({ where: { id: s.id }, data: { lastUsedAt: new Date() } });
  }
  return { sessionId: s.id, journeyId: s.journeyId, khatamId: s.journey.khatamId };
}

export async function revokeTrackerSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.trackerSession.updateMany({ where: { tokenDigest: digestOf(token), revokedAt: null }, data: { revokedAt: new Date() } });
  jar.set(COOKIE, "", { httpOnly: true, secure: env.isProd, sameSite: "lax", path: "/", maxAge: 0 });
}
