import { SURAHS } from "./metadata";

/** Lowercase, strip diacritics, drop apostrophes, hyphens→space, collapse whitespace. */
export function normalizeText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’'`´ʼʻʿʾ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ARTICLES = new Set(["al", "an", "ar", "as", "at", "az", "ad", "asy", "ash", "ath", "adz", "ats"]);

/** Extra spoken/transliteration variants, keyed by surah number. */
const EXTRA: Record<number, string[]> = {
  1: ["fatihah", "al fatiha", "fatiha", "al fatehah"],
  2: ["baqarah", "al baqoroh", "baqoroh", "al bakarah", "bakarah"],
  3: ["ali imran", "ali imron", "al imran", "imran"],
  4: ["nisa", "an nisaa", "an nisak"],
  5: ["maidah", "al maidah", "al maaidah"],
  6: ["anam", "al anam"],
  7: ["araf", "al araf"],
  9: ["taubah", "at taubah", "at tawbah", "tawbah", "bara ah"],
  18: ["kahf", "kahfi", "al kahfi"],
  20: ["taha", "ta ha", "thaha", "tha ha"],
  36: ["yasin", "ya sin", "yaasin", "yaseen"],
  55: ["rahman", "ar rahman"],
  56: ["waqiah", "al waqiah", "al waqi ah"],
  67: ["mulk", "al mulk"],
  109: ["kafirun", "al kafirun"],
  108: ["kautsar", "al kautsar", "kausar"],
  112: ["ikhlas", "al ikhlas"],
  113: ["falaq", "al falaq"],
  114: ["nas", "an nas", "an naas", "naas"],
};

export interface AliasEntry {
  /** Normalized alias, tokens separated by single spaces. */
  alias: string;
  tokens: string[];
  surahNumbers: number[];
}

function build(): AliasEntry[] {
  const map = new Map<string, Set<number>>();
  const add = (a: string, n: number) => {
    const key = normalizeText(a);
    if (!key) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key)!.add(n);
  };
  for (const s of SURAHS) {
    const full = normalizeText(s.name);
    add(full, s.number);
    const toks = full.split(" ");
    if (toks.length > 1 && ARTICLES.has(toks[0]!)) add(toks.slice(1).join(" "), s.number);
    add(full.replace(/ /g, ""), s.number); // "albaqarah"
    for (const e of EXTRA[s.number] ?? []) add(e, s.number);
  }
  return [...map.entries()].map(([alias, set]) => ({ alias, tokens: alias.split(" "), surahNumbers: [...set].sort((a, b) => a - b) }));
}

export const ALIASES: readonly AliasEntry[] = build();

/** Aliases (normalized) that point at more than one surah — never auto-resolved. */
export const AMBIGUOUS_ALIASES: ReadonlySet<string> = new Set(ALIASES.filter((a) => a.surahNumbers.length > 1).map((a) => a.alias));

/** Search surahs by number, name or alias (for the combobox). */
export function searchSurahs(query: string): number[] {
  const q = normalizeText(query);
  if (!q) return SURAHS.map((s) => s.number);
  if (/^\d+$/.test(q)) {
    const n = Number(q);
    const byNumber = SURAHS.filter((s) => String(s.number).startsWith(q)).map((s) => s.number);
    return n >= 1 && n <= 114 ? [n, ...byNumber.filter((x) => x !== n)] : byNumber;
  }
  const hits = new Set<number>();
  const exact: number[] = [];
  for (const a of ALIASES) if (a.alias === q) a.surahNumbers.forEach((n) => (hits.has(n) ? 0 : (hits.add(n), exact.push(n))));
  const starts: number[] = [];
  const contains: number[] = [];
  for (const a of ALIASES) {
    if (a.alias.startsWith(q)) a.surahNumbers.forEach((n) => (hits.has(n) ? 0 : (hits.add(n), starts.push(n))));
  }
  for (const a of ALIASES) {
    if (a.alias.includes(q)) a.surahNumbers.forEach((n) => (hits.has(n) ? 0 : (hits.add(n), contains.push(n))));
  }
  const rank = (x: number, y: number) => (starts.includes(x) === starts.includes(y) ? x - y : starts.includes(x) ? -1 : 1);
  return [...exact.sort((x, y) => x - y), ...[...starts, ...contains].sort(rank)];
}
