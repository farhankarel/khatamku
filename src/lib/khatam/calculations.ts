import { AVERAGE_DAYS_PER_MONTH, MUSHAF_PAGES, TOTAL_VERSES } from "./constants";
import { addCalendarDays, calendarDayDifference } from "./dates";
import type { PlanResult } from "./types";

/** Rough pages/day. null when it would not be meaningful. */
export function pagesPerDay(versesPerDay: number): number {
  return (versesPerDay * MUSHAF_PAGES) / TOTAL_VERSES;
}

export function formatPages(pages: number): string {
  if (pages > 0 && pages < 0.1) return "<0,1";
  if (pages < 1) return pages.toFixed(1).replace(".", ",");
  return String(Math.round(pages));
}

export function approxMonths(days: number): number | null {
  if (days < 30) return null;
  return Math.round((days / AVERAGE_DAYS_PER_MONTH) * 10) / 10;
}

export function formatMonths(months: number): string {
  return months.toFixed(1).replace(".", ",");
}

function build(
  mode: PlanResult["mode"],
  startDate: string,
  targetDate: string,
  durationDays: number,
  versesPerDay: number,
  baseline: number,
): PlanResult {
  const remaining = TOTAL_VERSES - baseline;
  const projectedDays = Math.ceil(remaining / versesPerDay);
  const lastDayVerses = remaining - versesPerDay * (projectedDays - 1);
  return {
    mode,
    startDate,
    targetDate,
    totalVerses: TOTAL_VERSES,
    baselineVersesRead: baseline,
    remainingVerses: remaining,
    durationDays,
    versesPerDay,
    lastDayVerses,
    projectedDays,
    projectedFinishDate: addCalendarDays(startDate, projectedDays - 1),
  };
}

function checkBaseline(baseline: number) {
  if (!Number.isInteger(baseline) || baseline < 0 || baseline >= TOTAL_VERSES) throw new RangeError("baseline out of range");
}

/** DATE mode: R = total - baseline; N = inclusive days; quota = ceil(R/N). Deadline is fixed. */
export function calculateDatePlan(startDate: string, targetDate: string, baseline = 0): PlanResult {
  checkBaseline(baseline);
  const n = calendarDayDifference(targetDate, startDate) + 1;
  if (n < 1) throw new RangeError("targetDate before startDate");
  const versesPerDay = Math.ceil((TOTAL_VERSES - baseline) / n);
  return build("DATE", startDate, targetDate, n, versesPerDay, baseline);
}

/** DAILY mode: quota is fixed; N = ceil(R/quota); targetDate = start + N - 1. */
export function calculateDailyPlan(startDate: string, versesPerDay: number, baseline = 0): PlanResult {
  checkBaseline(baseline);
  if (!Number.isInteger(versesPerDay) || versesPerDay < 1 || versesPerDay > TOTAL_VERSES) {
    throw new RangeError("versesPerDay out of range");
  }
  const n = Math.ceil((TOTAL_VERSES - baseline) / versesPerDay);
  const targetDate = addCalendarDays(startDate, n - 1);
  return build("DAILY", startDate, targetDate, n, versesPerDay, baseline);
}
