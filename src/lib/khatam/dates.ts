import { APP_TIMEZONE, MAX_HORIZON_YEARS } from "./constants";

/** Date-only values are ISO `YYYY-MM-DD` strings. Never converted through UTC instants of local time. */
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIso(iso: string): { y: number; m: number; d: number } | null {
  const match = ISO_RE.exec(iso);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function isValidIsoDate(iso: unknown): iso is string {
  return typeof iso === "string" && parseIso(iso) !== null;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function toIso(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Whole calendar days since 1970-01-01 (UTC midnight arithmetic — no DST involved). */
export function toDayNumber(iso: string): number {
  const p = parseIso(iso);
  if (!p) throw new Error(`Invalid ISO date: ${iso}`);
  return Date.UTC(p.y, p.m - 1, p.d) / 86_400_000;
}

export function fromDayNumber(n: number): string {
  const dt = new Date(n * 86_400_000);
  return toIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** b - a in calendar days. */
export function calendarDayDifference(b: string, a: string): number {
  return toDayNumber(b) - toDayNumber(a);
}

export function addCalendarDays(iso: string, days: number): string {
  return fromDayNumber(toDayNumber(iso) + days);
}

/** Adds calendar months, clamping to the last valid day of the target month. */
export function addCalendarMonths(iso: string, months: number): string {
  const p = parseIso(iso);
  if (!p) throw new Error(`Invalid ISO date: ${iso}`);
  const total = p.y * 12 + (p.m - 1) + months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return toIso(y, m, Math.min(p.d, daysInMonth(y, m)));
}

/** Today's calendar date in Asia/Jakarta. `now` is injectable for tests. */
export function todayInJakarta(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts; // en-CA => YYYY-MM-DD
}

export function maxSupportedDate(today: string): string {
  return addCalendarMonths(today, MAX_HORIZON_YEARS * 12);
}

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export const WEEKDAYS_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export function monthName(m: number): string {
  return MONTHS[m - 1] ?? "";
}

export function formatDateId(iso: string, style: "long" | "short" = "long"): string {
  const p = parseIso(iso);
  if (!p) return iso;
  const name = style === "long" ? MONTHS[p.m - 1] : SHORT_MONTHS[p.m - 1];
  return `${p.d} ${name} ${p.y}`;
}

/** 0 = Sunday. 1970-01-01 was a Thursday (4). */
export function weekdayOf(iso: string): number {
  return (((toDayNumber(iso) + 4) % 7) + 7) % 7;
}
