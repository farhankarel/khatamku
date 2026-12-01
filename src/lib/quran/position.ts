import { SURAHS, TOTAL_VERSES_CANON, getSurah } from "./metadata";

export interface Position {
  surahNumber: number;
  ayahNumber: number;
}

/** CUMULATIVE[i] = verses in surahs 1..i (CUMULATIVE[0] = 0). */
const CUMULATIVE: number[] = [0];
for (const s of SURAHS) CUMULATIVE.push((CUMULATIVE[CUMULATIVE.length - 1] ?? 0) + s.verseCount);

export function isValidPosition(surahNumber: unknown, ayahNumber: unknown): boolean {
  if (!Number.isInteger(surahNumber) || !Number.isInteger(ayahNumber)) return false;
  const s = getSurah(surahNumber as number);
  return !!s && (ayahNumber as number) >= 1 && (ayahNumber as number) <= s.verseCount;
}

/** globalIndex(surah, ayah) = sum(verseCounts of prior surahs) + ayah. Throws on invalid input. */
export function globalIndex(surahNumber: number, ayahNumber: number): number {
  if (!isValidPosition(surahNumber, ayahNumber)) throw new RangeError("Invalid surah/ayah");
  return (CUMULATIVE[surahNumber - 1] ?? 0) + ayahNumber;
}

/** Inverse of globalIndex. 0 (nothing read) and out-of-range map to null. */
export function fromGlobalIndex(index: number): Position | null {
  if (!Number.isInteger(index) || index < 1 || index > TOTAL_VERSES_CANON) return null;
  let lo = 1;
  let hi = SURAHS.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((CUMULATIVE[mid] ?? 0) >= index) hi = mid;
    else lo = mid + 1;
  }
  return { surahNumber: lo, ayahNumber: index - (CUMULATIVE[lo - 1] ?? 0) };
}

/** Next unread verse after `versesRead` completed verses, or null when finished. */
export function nextUnread(versesRead: number): Position | null {
  if (versesRead >= TOTAL_VERSES_CANON) return null;
  return fromGlobalIndex(versesRead + 1);
}

export function formatPosition(p: Position | null): string {
  if (!p) return "—";
  return `${getSurah(p.surahNumber)?.name ?? "?"} ${p.ayahNumber}`;
}
