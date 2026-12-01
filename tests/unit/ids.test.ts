import { describe, expect, it } from "vitest";
import { generateKhatamId, generateLegacyKhatamId, KHATAM_ID_RE, LEGACY6_ID_RE } from "@/lib/server/ids";
import { ID_EXAMPLE, isValidKhatamId, normalizeKhatamId } from "@/lib/khatam/id";

describe("Khatam ID generation (KH- + 8 digits)", () => {
  it("always has the KH-######## shape", () => {
    for (let i = 0; i < 5000; i++) expect(generateKhatamId()).toMatch(KHATAM_ID_RE);
    expect(ID_EXAMPLE).toMatch(KHATAM_ID_RE);
  });
  it("keeps leading zeros and covers the full range", () => {
    expect(generateKhatamId(() => 0)).toBe("KH-00000000");
    expect(generateKhatamId(() => 7)).toBe("KH-00000007");
    expect(generateKhatamId(() => 99_999_999)).toBe("KH-99999999");
  });
  it("asks the CSPRNG for the whole 10^8 range (not Math.random, not a smaller space)", () => {
    let seen = -1;
    generateKhatamId((max) => ((seen = max), 0));
    expect(seen).toBe(100_000_000);
  });
  it("is uniform: every digit position is evenly distributed (no bias)", () => {
    const N = 50_000;
    const pos: number[][] = Array.from({ length: 8 }, () => Array(10).fill(0));
    for (let i = 0; i < N; i++) {
      const digits = generateKhatamId().slice(3);
      for (let p = 0; p < 8; p++) pos[p]![Number(digits[p])]!++;
    }
    for (const counts of pos) for (const c of counts) expect(Math.abs(c - N / 10) / (N / 10)).toBeLessThan(0.06);
  });
  it("shows no obvious repetition in a modest sample", () => {
    // 3,000 draws from 10^8: the chance of any duplicate is ~4%, so only assert it is rare.
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) seen.add(generateKhatamId());
    expect(3000 - seen.size).toBeLessThanOrEqual(3);
  });
  it("legacy generator keeps the 6-digit shape", () => {
    expect(generateLegacyKhatamId()).toMatch(LEGACY6_ID_RE);
  });
});

describe("normalizeKhatamId", () => {
  it("canonicalises 8-digit IDs from loose input", () => {
    for (const v of ["KH-12345678", "kh-12345678", " kh 1234 5678 ", "12345678", "KH12345678", "KH-1234-5678"]) expect(normalizeKhatamId(v)).toBe("KH-12345678");
  });
  it("keeps existing 6-digit and 12-character IDs working", () => {
    for (const v of ["KH-123-456", "kh 123 456", "123456", "KH123456"]) expect(normalizeKhatamId(v)).toBe("KH-123-456");
    expect(normalizeKhatamId("kh-7qx4-m2pd-9trb")).toBe("KH-7QX4-M2PD-9TRB");
    expect(normalizeKhatamId("KH-OOOO-IIII-LLLL")).toBe("KH-0000-1111-1111");
  });
  it("rejects junk and wrong lengths", () => {
    for (const v of ["", "abc", "KH-1234567", "KH-123456789", "1234567", "123456789", "KH-12-345", "KH-ABCD1234", "KH-UUUU-0000-0000"]) expect(normalizeKhatamId(v)).toBeNull();
  });
  it("isValidKhatamId accepts only canonical forms", () => {
    expect(isValidKhatamId("KH-12345678")).toBe(true);
    expect(isValidKhatamId("KH-123-456")).toBe(true);
    expect(isValidKhatamId("KH-7QX4-M2PD-9TRB")).toBe(true);
    expect(isValidKhatamId("kh-12345678")).toBe(false);
    expect(isValidKhatamId("KH-1234-5678")).toBe(false);
  });
});
