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

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

const NUMBER_WORDS = new Set([...Object.keys(UNITS), "belas", "puluh", "ratus", "seratus", "sepuluh", "sebelas"]);

/** Closest surah alias for a window of up to 3 tokens, tolerant of 1–2 letter transcription errors. */
function fuzzyAlias(tokens: string[]): { start: number; len: number; nums: number[]; alias: string } | "AMBIGUOUS" | null {
  let bestD = 99;
  let found: { start: number; len: number; nums: number[]; alias: string }[] = [];
  for (let n = 1; n <= 3; n++) {
    for (let s = 0; s + n <= tokens.length; s++) {
      const win = tokens.slice(s, s + n);
      if (win.some((t) => FILLER.has(t) || NUMBER_WORDS.has(t) || /^\d+$/.test(t))) continue;
      const joined = win.join("");
      if (joined.length < 4) continue;
      const limit = joined.length >= 9 ? 3 : joined.length >= 6 ? 2 : 1;
      for (const a of ALIASES) {
        const target = a.tokens.join("");
        if (target.length < 4) continue;
        const d = editDistance(joined, target);
        if (d > limit) continue;
        if (d < bestD) {
          bestD = d;
          found = [{ start: s, len: n, nums: a.surahNumbers, alias: a.alias }];
        } else if (d === bestD) found.push({ start: s, len: n, nums: a.surahNumbers, alias: a.alias });
      }
    }
  }
  if (found.length === 0) return null;
  const nums = new Set(found.flatMap((f) => f.nums));
  if (nums.size !== 1 || found.some((f) => AMBIGUOUS_ALIASES.has(f.alias))) return "AMBIGUOUS";
  return found.reduce((a, b) => (b.len > a.len ? b : a));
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

  // "surat 2 ayat 255" / "surat dua ayat dua ratus lima puluh lima": surah given as a number.
  if (best.length === 0) {
    const sep = tokens.findIndex((t) => t === "ayat" || t === "ayah");
    if (sep > 0 && sep < tokens.length - 1) {
      const left = tokens.slice(0, sep).filter((t) => !FILLER.has(t));
      const right = tokens.slice(sep + 1);
      const toNum = (t: string[]) => (t.length === 1 && /^\d+$/.test(t[0]!) ? Number(t[0]) : parseIndonesianNumber(t));
      const sn = toNum(left);
      const an = toNum(right.filter((t) => !FILLER.has(t)));
      if (sn !== null && an !== null) {
        if (sn < 1 || sn > 114) return { status: "UNCLEAR" };
        const max = getSurah(sn)!.verseCount;
        if (an < 1 || an > max) return { status: "INVALID_VERSE", surahNumber: sn, ayahNumber: an, max };
        return { status: "OK", surahNumber: sn, ayahNumber: an };
      }
    }
    // Speech engines often misspell names ("al bakoroh"): fuzzy-match a window of tokens.
    const fz = fuzzyAlias(tokens);
    if (fz === "AMBIGUOUS") return { status: "UNCLEAR" };
    if (fz) {
      best = [{ start: fz.start, len: fz.len, nums: fz.nums, alias: fz.alias }];
      bestLen = fz.len;
    }
  }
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
