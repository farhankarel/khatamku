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
): PlanResult {
  const projectedDays = Math.ceil(TOTAL_VERSES / versesPerDay);
  const lastDayVerses = TOTAL_VERSES - versesPerDay * (projectedDays - 1);
  return {
    mode,
    startDate,
    targetDate,
    totalVerses: TOTAL_VERSES,
    durationDays,
    versesPerDay,
    lastDayVerses,
    projectedDays,
    projectedFinishDate: addCalendarDays(startDate, projectedDays - 1),
  };
}

/** DATE mode: caller must have validated dates (start <= target). */
export function calculateDatePlan(startDate: string, targetDate: string): PlanResult {
  const n = calendarDayDifference(targetDate, startDate) + 1;
  if (n < 1) throw new RangeError("targetDate before startDate");
  const versesPerDay = Math.ceil(TOTAL_VERSES / n);
  return build("DATE", startDate, targetDate, n, versesPerDay);
}

/** DAILY mode: caller must have validated 1..TOTAL_VERSES integer. */
export function calculateDailyPlan(startDate: string, versesPerDay: number): PlanResult {
  if (!Number.isInteger(versesPerDay) || versesPerDay < 1 || versesPerDay > TOTAL_VERSES) {
    throw new RangeError("versesPerDay out of range");
  }
  const n = Math.ceil(TOTAL_VERSES / versesPerDay);
  const targetDate = addCalendarDays(startDate, n - 1);
  return build("DAILY", startDate, targetDate, n, versesPerDay);
}
