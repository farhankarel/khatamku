import { describe, expect, it } from "vitest";
import { parseCommand, parseIndonesianNumber } from "@/lib/voice/parse-command";
import { AMBIGUOUS_ALIASES } from "@/lib/quran/aliases";

const ok = (surahNumber: number, ayahNumber: number) => ({ status: "OK", surahNumber, ayahNumber });

describe("parseCommand (PRD table)", () => {
  it("surat al baqarah 120", () => expect(parseCommand("surat al baqarah 120")).toEqual(ok(2, 120)));
  it("Al Baqarah ayat seratus dua puluh", () => expect(parseCommand("Al Baqarah ayat seratus dua puluh")).toEqual(ok(2, 120)));
  it("al fatihah 7", () => expect(parseCommand("al fatihah 7")).toEqual(ok(1, 7)));
  it("surat an nas ayat 6", () => expect(parseCommand("surat an nas ayat 6")).toEqual(ok(114, 6)));
  it("al baqarah 999 => invalid verse", () => expect(parseCommand("al baqarah 999")).toMatchObject({ status: "INVALID_VERSE", max: 286 }));
  it("missing ayah / missing surah are incomplete", () => {
    expect(parseCommand("al baqarah")).toMatchObject({ status: "INCOMPLETE", missing: "AYAH", surahNumber: 2 });
    expect(parseCommand("ayat 120")).toMatchObject({ status: "INCOMPLETE", missing: "SURAH", ayahNumber: 120 });
  });
  it("garbage is unclear", () => {
    expect(parseCommand("")).toEqual({ status: "UNCLEAR" });
    expect(parseCommand("halo apa kabar")).toEqual({ status: "UNCLEAR" });
    expect(parseCommand("al baqarah banyak sekali")).toEqual({ status: "UNCLEAR" });
  });
  it("handles variants, punctuation, case and diacritics", () => {
    expect(parseCommand("Surah Al-Baqarah, ayat 120.")).toEqual(ok(2, 120));
    expect(parseCommand("ALI IMRAN 1")).toEqual(ok(3, 1));
    expect(parseCommand("surat yasin ayat 83")).toEqual(ok(36, 83));
    expect(parseCommand("an nasr 3")).toEqual(ok(110, 3));
    expect(parseCommand("as saffat 182")).toEqual(ok(37, 182));
    expect(parseCommand("as saff 14")).toEqual(ok(61, 14));
  });
  it("does not treat the surah match as the ayah", () => {
    expect(parseCommand("ya sin 83")).toEqual(ok(36, 83));
  });
  it("has no ambiguous alias that would silently resolve", () => {
    expect(AMBIGUOUS_ALIASES.size).toBeGreaterThanOrEqual(0);
    for (const a of AMBIGUOUS_ALIASES) expect(parseCommand(`${a} 1`).status).toBe("UNCLEAR");
  });
});

describe("parseIndonesianNumber", () => {
  it.each([
    [["satu"], 1], [["sepuluh"], 10], [["sebelas"], 11], [["dua", "belas"], 12], [["dua", "puluh"], 20],
    [["dua", "puluh", "satu"], 21], [["seratus"], 100], [["seratus", "dua", "puluh"], 120], [["seratus", "sebelas"], 111],
    [["dua", "ratus", "delapan", "puluh", "enam"], 286], [["dua", "ratus", "enam"], 206], [["seratus", "lima"], 105],
  ])("%j => %i", (t, n) => expect(parseIndonesianNumber(t as string[])).toBe(n));
  it("rejects junk", () => {
    expect(parseIndonesianNumber([])).toBeNull();
    expect(parseIndonesianNumber(["dua", "kucing"])).toBeNull();
  });
});

describe("parseCommand (real-world speech output)", () => {
  it("surah given as a number", () => {
    expect(parseCommand("surat 2 ayat 255")).toEqual(ok(2, 255));
    expect(parseCommand("surah dua ayat dua ratus lima puluh lima")).toEqual(ok(2, 255));
    expect(parseCommand("surat 114 ayat 6")).toEqual(ok(114, 6));
    expect(parseCommand("surat 200 ayat 6")).toEqual({ status: "UNCLEAR" });
    expect(parseCommand("surat 1 ayat 99")).toMatchObject({ status: "INVALID_VERSE", max: 7 });
  });
  it("tolerates misspelt names from the speech engine", () => {
    expect(parseCommand("surat al bakoroh ayat 120")).toEqual(ok(2, 120));
    expect(parseCommand("alfatiha 5")).toEqual(ok(1, 5));
    expect(parseCommand("surat yasiin ayat 10")).toEqual(ok(36, 10));
    expect(parseCommand("al kahfi ayat 10")).toEqual(ok(18, 10));
    expect(parseCommand("al ikhlas ayat 3")).toEqual(ok(112, 3));
  });
  it("does not fuzzy-match random words", () => {
    expect(parseCommand("selamat pagi semuanya")).toEqual({ status: "UNCLEAR" });
    expect(parseCommand("tolong catat bacaan saya 5")).toMatchObject({ status: expect.stringMatching(/UNCLEAR|INCOMPLETE/) });
  });
});
