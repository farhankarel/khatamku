import { describe, expect, it } from "vitest";
import { calculateDailyPlan, calculateDatePlan, formatPages } from "@/lib/khatam/calculations";
import { addCalendarMonths, todayInJakarta, weekdayOf } from "@/lib/khatam/dates";

describe("DATE mode fixtures", () => {
  it("2027-01-01..2027-12-31 => 365 days, 18/day", () => {
    const p = calculateDatePlan("2027-01-01", "2027-12-31");
    expect(p.durationDays).toBe(365);
    expect(p.versesPerDay).toBe(18);
    expect(p.targetDate).toBe("2027-12-31");
  });
  it("start=end => 1 day, 6236/day", () => {
    const p = calculateDatePlan("2027-05-05", "2027-05-05");
    expect(p.durationDays).toBe(1);
    expect(p.versesPerDay).toBe(6236);
    expect(p.lastDayVerses).toBe(6236);
  });
  it("leap day 2028-02-28..2028-03-01 => 3 days, 2079/day", () => {
    const p = calculateDatePlan("2028-02-28", "2028-03-01");
    expect(p.durationDays).toBe(3);
    expect(p.versesPerDay).toBe(2079);
  });
  it("last day never negative", () => {
    for (const end of ["2027-01-10", "2027-03-03", "2029-12-31"]) {
      const p = calculateDatePlan("2027-01-01", end);
      expect(p.lastDayVerses).toBeGreaterThan(0);
      expect(p.lastDayVerses).toBeLessThanOrEqual(p.versesPerDay);
    }
  });
});

describe("DAILY mode fixtures", () => {
  it.each([
    [10, 624, 6],
    [15, 416, 11],
    [20, 312, 16],
    [30, 208, 26],
    [50, 125, 36],
  ])("%i ayat => %i days, last %i", (v, days, last) => {
    const p = calculateDailyPlan("2027-01-01", v);
    expect(p.durationDays).toBe(days);
    expect(p.lastDayVerses).toBe(last);
  });
  it("6236 => 1 day, finish = start", () => {
    const p = calculateDailyPlan("2027-01-01", 6236);
    expect(p.durationDays).toBe(1);
    expect(p.targetDate).toBe("2027-01-01");
  });
  it("rejects invalid", () => {
    for (const v of [0, -1, 1.5, 6237, NaN]) expect(() => calculateDailyPlan("2027-01-01", v)).toThrow();
  });
});

describe("date helpers", () => {
  it("clamps month arithmetic", () => {
    expect(addCalendarMonths("2026-08-31", 6)).toBe("2027-02-28");
    expect(addCalendarMonths("2027-08-31", 6)).toBe("2028-02-29");
    expect(addCalendarMonths("2026-01-15", 12)).toBe("2027-01-15");
    expect(addCalendarMonths("2026-01-15", 18)).toBe("2027-07-15");
  });
  it("uses Asia/Jakarta for today", () => {
    expect(todayInJakarta(new Date("2026-12-31T17:30:00Z"))).toBe("2027-01-01");
    expect(todayInJakarta(new Date("2026-12-31T16:59:00Z"))).toBe("2026-12-31");
  });
  it("weekday", () => {
    expect(weekdayOf("2026-11-30")).toBe(1); // Monday
    expect(weekdayOf("1970-01-01")).toBe(4);
  });
  it("formats pages", () => {
    expect(formatPages(0.05)).toBe("<0,1");
    expect(formatPages(0.5)).toBe("0,5");
    expect(formatPages(1.6)).toBe("2");
  });
});
