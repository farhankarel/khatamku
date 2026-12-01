import { describe, expect, it } from "vitest";
import { SURAHS, TOTAL_VERSES_CANON } from "@/lib/quran/metadata";
import { formatPosition, fromGlobalIndex, globalIndex, isValidPosition, nextUnread } from "@/lib/quran/position";
import { searchSurahs } from "@/lib/quran/aliases";

describe("metadata", () => {
  it("114 consecutive surahs summing to 6236", () => {
    expect(SURAHS).toHaveLength(114);
    SURAHS.forEach((s, i) => expect(s.number).toBe(i + 1));
    expect(SURAHS.reduce((a, s) => a + s.verseCount, 0)).toBe(6236);
    expect(TOTAL_VERSES_CANON).toBe(6236);
  });
  it("known per-surah counts", () => {
    const c = (n: number) => SURAHS[n - 1]!.verseCount;
    expect([c(1), c(2), c(3), c(9), c(18), c(36), c(55), c(112), c(114)]).toEqual([7, 286, 200, 129, 110, 83, 78, 4, 6]);
  });
});

describe("position fixtures (PRD §7)", () => {
  it("Al-Fatihah 7 => 7 read, next Al-Baqarah 1", () => {
    expect(globalIndex(1, 7)).toBe(7);
    expect(formatPosition(nextUnread(7))).toBe("Al-Baqarah 1");
  });
  it("Al-Baqarah 100 => 107, 6129 remaining", () => {
    expect(globalIndex(2, 100)).toBe(107);
    expect(6236 - 107).toBe(6129);
  });
  it("Al-Baqarah 120 => 127, next Al-Baqarah 121", () => {
    expect(globalIndex(2, 120)).toBe(127);
    expect(nextUnread(127)).toEqual({ surahNumber: 2, ayahNumber: 121 });
  });
  it("100 -> 120 is +20, not +127", () => {
    expect(globalIndex(2, 120) - globalIndex(2, 100)).toBe(20);
  });
  it("Al-Baqarah 286 -> Ali 'Imran 1 is +1", () => {
    expect(globalIndex(3, 1) - globalIndex(2, 286)).toBe(1);
  });
  it("An-Nas 6 => 6236, no next", () => {
    expect(globalIndex(114, 6)).toBe(6236);
    expect(nextUnread(6236)).toBeNull();
  });
  it("round-trips every verse", () => {
    for (let i = 1; i <= 6236; i++) {
      const p = fromGlobalIndex(i)!;
      expect(globalIndex(p.surahNumber, p.ayahNumber)).toBe(i);
    }
    expect(fromGlobalIndex(0)).toBeNull();
    expect(fromGlobalIndex(6237)).toBeNull();
  });
  it("rejects invalid positions", () => {
    for (const [s, a] of [[0, 1], [115, 1], [1, 0], [1, 8], [2, 1.5], [2, -1], [2, 287]] as const) {
      expect(isValidPosition(s, a)).toBe(false);
      expect(() => globalIndex(s, a)).toThrow();
    }
  });
});

describe("surah search", () => {
  it("finds by name, alias and number", () => {
    expect(searchSurahs("baqarah")[0]).toBe(2);
    expect(searchSurahs("ali imran")[0]).toBe(3);
    expect(searchSurahs("114")[0]).toBe(114);
    expect(searchSurahs("")).toHaveLength(114);
    expect(searchSurahs("nas")).toContain(114);
    expect(searchSurahs("an nas")[0]).toBe(114); // exact match outranks An-Nasr (110)
    expect(searchSurahs("an nasr")[0]).toBe(110);
    expect(searchSurahs("as saff")[0]).toBe(61); // not As-Saffat (37)
  });
});
