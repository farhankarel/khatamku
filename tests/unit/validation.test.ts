import { describe, expect, it } from "vitest";
import { createJourneySchema, resolveDisplayName, validateDateRange } from "@/lib/khatam/validation";

const base = { useCustomName: false, email: "  Test@Example.com " };

describe("createJourneySchema", () => {
  it("accepts and normalizes DATE", () => {
    const r = createJourneySchema.safeParse({ mode: "DATE", startDate: "2027-01-01", targetDate: "2027-12-31", ...base });
    expect(r.success && r.data.email).toBe("test@example.com");
  });
  it("rejects invalid calendar date", () => {
    expect(createJourneySchema.safeParse({ mode: "DATE", startDate: "2027-02-30", targetDate: "2027-12-31", ...base }).success).toBe(false);
  });
  it.each([0, -3, 1.5, 6237, "10", null])("rejects versesPerDay %s", (v) => {
    expect(createJourneySchema.safeParse({ mode: "DAILY", versesPerDay: v, ...base }).success).toBe(false);
  });
  it("rejects unexpected / cross-mode fields", () => {
    expect(createJourneySchema.safeParse({ mode: "DAILY", versesPerDay: 10, targetDate: "2027-01-01", ...base }).success).toBe(false);
    expect(createJourneySchema.safeParse({ mode: "DATE", startDate: "2027-01-01", targetDate: "2027-01-02", durationDays: 1, ...base }).success).toBe(false);
  });
  it("rejects bad email", () => {
    for (const email of ["", "abc", "a@b", "a b@c.com"]) {
      expect(createJourneySchema.safeParse({ mode: "DAILY", versesPerDay: 10, useCustomName: false, email }).success).toBe(false);
    }
  });
  it("rejects names over 80 chars, and a name when custom is off", () => {
    expect(createJourneySchema.safeParse({ mode: "DAILY", versesPerDay: 10, useCustomName: true, displayName: "a".repeat(81), email: "a@b.co" }).success).toBe(false);
    expect(createJourneySchema.safeParse({ mode: "DAILY", versesPerDay: 10, useCustomName: false, displayName: "Budi", email: "a@b.co" }).success).toBe(false);
  });
});

describe("resolveDisplayName", () => {
  it("falls back to Hamba Allah", () => {
    expect(resolveDisplayName({ useCustomName: false })).toEqual({ displayName: "Hamba Allah", isAnonymous: true });
    expect(resolveDisplayName({ useCustomName: true, displayName: "   " }).isAnonymous).toBe(true);
    expect(resolveDisplayName({ useCustomName: true, displayName: " Sari " })).toEqual({ displayName: "Sari", isAnonymous: false });
  });
});

describe("validateDateRange", () => {
  const today = "2027-01-10";
  it("covers rules", () => {
    expect(validateDateRange(null, null, today)).toBe("START_REQUIRED");
    expect(validateDateRange("2027-01-09", "2027-02-01", today)).toBe("START_PAST");
    expect(validateDateRange("2027-01-10", null, today)).toBe("TARGET_REQUIRED");
    expect(validateDateRange("2027-01-12", "2027-01-11", today)).toBe("TARGET_BEFORE_START");
    expect(validateDateRange("2027-01-10", "2027-01-10", today)).toBeNull();
    expect(validateDateRange("2027-01-10", "3000-01-01", today)).toBe("OUT_OF_RANGE");
  });
});
