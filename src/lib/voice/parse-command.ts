import { ALIASES, AMBIGUOUS_ALIASES, normalizeText } from "../quran/aliases";
import { getSurah } from "../quran/metadata";

export type ParseResult =
  | { status: "OK"; surahNumber: number; ayahNumber: number }
  | { status: "INVALID_VERSE"; surahNumber: number; ayahNumber: number; max: number }
  | { status: "INCOMPLETE"; missing: "SURAH" | "AYAH"; surahNumber?: number; ayahNumber?: number }
  | { status: "UNCLEAR"; candidates?: number[] };

const UNITS: Record<string, number> = {
  nol: 0, kosong: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9,
};
const FILLER = new Set(["surat", "surah", "sura", "ayat", "ayah", "ke", "nomor", "no", "yang", "terakhir"]);

/** Parses Indonesian number words 0–999 ("seratus dua puluh" → 120). Null when not fully a number. */
export function parseIndonesianNumber(tokens: string[]): number | null {
  if (tokens.length === 0) return null;
  let i = 0;
  let total = 0;
  const unit = (t: string | undefined) => (t !== undefined && t in UNITS ? UNITS[t]! : null);

  // hundreds
  const t0 = tokens[i];
  if (t0 === "seratus") {
    total += 100;
    i++;
  } else if (unit(t0) !== null && tokens[i + 1] === "ratus") {
    total += unit(t0)! * 100;
    i += 2;
  }
  // tens / teens / units
  const t = tokens[i];
  if (t === undefined) return i > 0 ? total : null;
  if (t === "sepuluh") {
    total += 10;
    i++;
  } else if (t === "sebelas") {
    total += 11;
    i++;
  } else if (unit(t) !== null && tokens[i + 1] === "belas") {
    total += 10 + unit(t)!;
    i += 2;
  } else if ((unit(t) !== null && tokens[i + 1] === "puluh") || t === "sepuluh") {
    total += unit(t)! * 10;
    i += 2;
    const u = tokens[i];
    if (u !== undefined && unit(u) !== null && unit(u)! > 0) {
      total += unit(u)!;
      i++;
    }
  } else if (unit(t) !== null) {
    total += unit(t)!;
    i++;
  }
  if (i !== tokens.length) return null; // leftover words => not a clean number
  return total;
}

/** Deterministic parser for "surat <nama> [ayat] <angka>" spoken/typed commands (id-ID). */
export function parseCommand(transcript: string): ParseResult {
  const text = normalizeText(transcript);
  if (!text) return { status: "UNCLEAR" };
  const tokens = text.split(" ");

  // find longest alias occurrence (whole-token match)
  let best: { start: number; len: number; nums: number[]; alias: string }[] = [];
  let bestLen = 0;
  for (const a of ALIASES) {
    const n = a.tokens.length;
    for (let s = 0; s + n <= tokens.length; s++) {
      let ok = true;
      for (let k = 0; k < n; k++) if (tokens[s + k] !== a.tokens[k]) ok = false;
      if (!ok) continue;
      if (n > bestLen) {
        best = [{ start: s, len: n, nums: a.surahNumbers, alias: a.alias }];
        bestLen = n;
      } else if (n === bestLen) best.push({ start: s, len: n, nums: a.surahNumbers, alias: a.alias });
    }
  }

  let surahNumber: number | undefined;
  let rest = tokens;
  if (best.length > 0) {
    const distinct = new Map<string, (typeof best)[number]>();
    for (const b of best) distinct.set(`${b.start}:${b.alias}`, b);
    const nums = new Set<number>();
    for (const b of distinct.values()) b.nums.forEach((x) => nums.add(x));
    const positions = new Set([...distinct.values()].map((b) => b.start));
    if (nums.size !== 1 || positions.size !== 1 || [...distinct.values()].some((b) => AMBIGUOUS_ALIASES.has(b.alias))) {
      return { status: "UNCLEAR", candidates: [...nums] };
    }
    const b = [...distinct.values()][0]!;
    surahNumber = [...nums][0];
    rest = [...tokens.slice(0, b.start), ...tokens.slice(b.start + b.len)];
  }

  rest = rest.filter((t) => !FILLER.has(t));
  let ayahNumber: number | undefined;
  if (rest.length > 0) {
    if (rest.length === 1 && /^\d+$/.test(rest[0]!)) ayahNumber = Number(rest[0]);
    else {
      const w = parseIndonesianNumber(rest);
      if (w === null) return { status: "UNCLEAR" };
      ayahNumber = w;
    }
  }

  if (surahNumber === undefined) {
    return ayahNumber === undefined ? { status: "UNCLEAR" } : { status: "INCOMPLETE", missing: "SURAH", ayahNumber };
  }
  if (ayahNumber === undefined) return { status: "INCOMPLETE", missing: "AYAH", surahNumber };
  const max = getSurah(surahNumber)!.verseCount;
  if (ayahNumber < 1 || ayahNumber > max) return { status: "INVALID_VERSE", surahNumber, ayahNumber, max };
  return { status: "OK", surahNumber, ayahNumber };
}
