import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { generateKhatamId, generateLegacyKhatamId, KHATAM_ID_RE, LEGACY_ID_RE } from "@/lib/server/ids";
import { ID_ALPHABET, isLegacyId, normalizeKhatamId } from "@/lib/khatam/id";

describe("Khatam ID generation", () => {
  it("matches the new format and uses only the Crockford alphabet", () => {
    for (let i = 0; i < 2000; i++) {
      const id = generateKhatamId();
      expect(id).toMatch(KHATAM_ID_RE);
      expect(isLegacyId(id)).toBe(false);
    }
    expect(ID_ALPHABET).toHaveLength(32);
    expect(new Set(ID_ALPHABET).size).toBe(32);
    expect(ID_ALPHABET).not.toMatch(/[ILOU]/);
  });
  it("is unique across a large sample (60 bits of entropy)", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100_000; i++) seen.add(generateKhatamId());
    expect(seen.size).toBe(100_000);
  });
  it("is uniformly distributed (no biased characters)", () => {
    const counts = new Map<string, number>();
    const N = 40_000;
    for (let i = 0; i < N; i++) for (const ch of generateKhatamId().replace(/KH|-/g, "")) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    const total = N * 12;
    const expected = total / 32;
    expect(counts.size).toBe(32);
    for (const c of counts.values()) expect(Math.abs(c - expected) / expected).toBeLessThan(0.03);
  });
  it("draws from the CSPRNG (not Math.random) and maps bytes without bias", () => {
    expect(generateKhatamId(() => new Uint8Array(12).fill(0))).toBe("KH-0000-0000-0000");
    expect(generateKhatamId(() => new Uint8Array(12).fill(255))).toBe("KH-ZZZZ-ZZZZ-ZZZZ"); // 255 & 31 = 31 => 'Z'
    expect(generateKhatamId(randomBytes)).toMatch(KHATAM_ID_RE);
  });
  it("legacy generator keeps the 6-digit shape", () => {
    expect(generateLegacyKhatamId()).toMatch(LEGACY_ID_RE);
  });
});

describe("normalizeKhatamId", () => {
  it("canonicalises the new format from loose input", () => {
    expect(normalizeKhatamId("kh-7qx4-m2pd-9trb")).toBe("KH-7QX4-M2PD-9TRB");
    expect(normalizeKhatamId("  kh 7qx4 m2pd 9trb ")).toBe("KH-7QX4-M2PD-9TRB");
    expect(normalizeKhatamId("7QX4M2PD9TRB")).toBe("KH-7QX4-M2PD-9TRB");
    expect(normalizeKhatamId("KH7QX4M2PD9TRB")).toBe("KH-7QX4-M2PD-9TRB");
  });
  it("forgives Crockford look-alikes (O→0, I/L→1) and rejects U", () => {
    expect(normalizeKhatamId("KH-OOOO-IIII-LLLL")).toBe("KH-0000-1111-1111");
    expect(normalizeKhatamId("KH-UUUU-0000-0000")).toBeNull();
  });
  it("a 12-char ID that itself starts with KH is not mistaken for a prefix", () => {
    expect(normalizeKhatamId("KH23-4567-89AB")).toBe("KH-KH23-4567-89AB");
  });
  it("still accepts legacy 6-digit IDs in every pasted form", () => {
    for (const v of ["KH-123-456", "kh 123 456", "123456", "123-456", "KH123456"]) expect(normalizeKhatamId(v)).toBe("KH-123-456");
  });
  it("rejects junk", () => {
    for (const v of ["", "abc", "KH-12-345", "KH-7QX4-M2PD", "KH-7QX4-M2PD-9TRB-XXXX", "12345", "1234567"]) expect(normalizeKhatamId(v)).toBeNull();
  });
});
