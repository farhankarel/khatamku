import { describe, expect, it } from "vitest";
import { calculateDailyPlan, calculateDatePlan } from "@/lib/khatam/calculations";
import { computeSnapshot, floorPercent, previewLog, type TrackerInput } from "@/lib/khatam/tracker";
import { addCalendarDays } from "@/lib/khatam/dates";

describe("creation calc with baseline (PRD fixtures)", () => {
  it("DATE no baseline: 365 d, 18/day", () => {
    const p = calculateDatePlan("2027-01-01", "2027-12-31", 0);
    expect([p.durationDays, p.versesPerDay]).toEqual([365, 18]);
  });
  it("DATE baseline 107: 365 d, 17/day, remaining 6129", () => {
    const p = calculateDatePlan("2027-01-01", "2027-12-31", 107);
    expect([p.durationDays, p.versesPerDay, p.remainingVerses]).toEqual([365, 17, 6129]);
  });
  it("DATE same day baseline 107: 6129/day", () => {
    expect(calculateDatePlan("2027-05-05", "2027-05-05", 107).versesPerDay).toBe(6129);
  });
  it("DATE leap span baseline 0: 3 days 2079/day", () => {
    const p = calculateDatePlan("2028-02-28", "2028-03-01", 0);
    expect([p.durationDays, p.versesPerDay]).toEqual([3, 2079]);
  });
  it("DAILY 20 baseline 0: 312 d, final 16", () => {
    const p = calculateDailyPlan("2027-01-01", 20, 0);
    expect([p.durationDays, p.lastDayVerses]).toEqual([312, 16]);
  });
  it("DAILY 20 baseline 127: 306 d, final 9", () => {
    const p = calculateDailyPlan("2027-01-01", 20, 127);
    expect([p.durationDays, p.lastDayVerses]).toEqual([306, 9]);
  });
  it("final day never exceeds quota or remaining", () => {
    for (const b of [0, 1, 107, 6000, 6235]) for (const q of [1, 7, 20, 6236]) {
      const p = calculateDailyPlan("2027-01-01", q, b);
      expect(p.lastDayVerses).toBeGreaterThan(0);
      expect(p.lastDayVerses).toBeLessThanOrEqual(Math.min(q, p.remainingVerses));
    }
  });
  it("rejects a completed baseline", () => {
    expect(() => calculateDailyPlan("2027-01-01", 20, 6236)).toThrow();
    expect(() => calculateDatePlan("2027-01-01", "2027-02-01", 6236)).toThrow();
  });
});

const today = "2027-03-10";
const base = (o: Partial<TrackerInput> = {}): TrackerInput => ({
  mode: "DAILY", startDate: "2027-03-01", targetDate: "2028-01-01", plannedDailyTarget: 20, plannedDurationDays: 306,
  baselineVersesRead: 107, versesRead: 107, todayRead: 0, today, ...o,
});

describe("tracker snapshot", () => {
  it("DAILY 20 baseline 107 then Baqarah 120 today: todayRemaining 0, finish today+306", () => {
    const s = computeSnapshot(base({ versesRead: 127, todayRead: 20 }));
    expect(s.remainingVerses).toBe(6109);
    expect(s.todayRemaining).toBe(0);
    expect(s.projectedFinishDate).toBe(addCalendarDays(today, 306));
  });
  it("two logs +10 and +5 on DAILY 20: todayRemaining 5", () => {
    expect(computeSnapshot(base({ versesRead: 122, todayRead: 15 })).todayRemaining).toBe(5);
  });
  it("todayRemaining never exceeds remaining", () => {
    const s = computeSnapshot(base({ versesRead: 6230, todayRead: 0 }));
    expect(s.todayRemaining).toBe(6);
  });
  it("An-Nas 6 completes: 100%, nothing left, no division", () => {
    const s = computeSnapshot(base({ versesRead: 6236, todayRead: 50 }));
    expect([s.completed, s.percent, s.remainingVerses, s.todayRemaining, s.projectedFinishDate, s.status]).toEqual([true, 100, 0, 0, null, "COMPLETED"]);
  });
  it("percent never rounds an unfinished journey up to 100", () => {
    expect(floorPercent(6235)).toBe(99.9);
    expect(floorPercent(6236)).toBe(100);
    expect(floorPercent(0)).toBe(0);
    expect(floorPercent(127)).toBe(2);
  });
  it("DATE quota stays stable across same-day entries", () => {
    const common = { mode: "DATE" as const, startDate: "2027-03-01", targetDate: "2027-12-31", plannedDailyTarget: 17, baselineVersesRead: 107 };
    const before = computeSnapshot({ ...common, plannedDurationDays: 306, versesRead: 107, todayRead: 0, today });
    const after = computeSnapshot({ ...common, plannedDurationDays: 306, versesRead: 107 + 10, todayRead: 10, today });
    expect(after.currentDailyTarget).toBe(before.currentDailyTarget);
    expect(after.todayRemaining).toBe(Math.max(0, before.currentDailyTarget! - 10));
  });
  it("DATE exceeding quota shows 0 remaining, never negative", () => {
    const s = computeSnapshot({ mode: "DATE", startDate: "2027-03-01", targetDate: "2027-12-31", plannedDailyTarget: 17, plannedDurationDays: 306, baselineVersesRead: 107, versesRead: 1107, todayRead: 1000, today });
    expect(s.todayRemaining).toBe(0);
  });
  it("DATE overdue: no deadline quota, suggests original, neutral", () => {
    const s = computeSnapshot({ mode: "DATE", startDate: "2027-01-01", targetDate: "2027-02-01", plannedDailyTarget: 17, plannedDurationDays: 32, baselineVersesRead: 0, versesRead: 500, todayRead: 0, today });
    expect([s.overdue, s.currentDailyTarget, s.suggestedDailyTarget, s.daysLeft]).toEqual([true, null, 17, null]);
    expect(s.projectedFinishDate).toBe(addCalendarDays(today, Math.ceil((5736 - 17) / 17)));
  });
  it("future start: planned, quota not active, forecast from start", () => {
    const s = computeSnapshot(base({ startDate: "2027-04-01", versesRead: 107, today }));
    expect([s.beforeStart, s.status, s.todayRemaining, s.anchor]).toEqual([true, "PLANNED", null, "2027-04-01"]);
    expect(s.projectedFinishDate).toBe(addCalendarDays("2027-04-01", Math.ceil((6129 - 20) / 20)));
  });
  it("future start with early log is ACTIVE", () => {
    expect(computeSnapshot(base({ startDate: "2027-04-01", versesRead: 117 })).status).toBe("ACTIVE");
  });
});

describe("previewLog", () => {
  it("forward / same / backward", () => {
    expect(previewLog(107, 127)).toMatchObject({ kind: "FORWARD", delta: 20, resultingRemaining: 6109 });
    expect(previewLog(107, 107).kind).toBe("SAME");
    expect(previewLog(107, 100).kind).toBe("BACKWARD");
    expect(previewLog(6000, 6236).completes).toBe(true);
  });
});
