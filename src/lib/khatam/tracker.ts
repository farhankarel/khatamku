import { TOTAL_VERSES } from "./constants";
import { addCalendarDays, calendarDayDifference } from "./dates";
import type { Mode } from "./types";

export interface TrackerInput {
  mode: Mode;
  startDate: string;
  /** DATE: fixed deadline. DAILY: the ORIGINAL estimate (immutable). */
  targetDate: string;
  plannedDailyTarget: number;
  plannedDurationDays: number;
  baselineVersesRead: number;
  versesRead: number;
  /** Sum of deltas logged on `today` (baseline excluded). */
  todayRead: number;
  today: string;
}

export type EffectiveStatus = "PLANNED" | "ACTIVE" | "COMPLETED";

export interface TrackerSnapshot {
  remainingVerses: number;
  /** Floor to one decimal; never 100 unless finished. */
  percent: number;
  completed: boolean;
  status: EffectiveStatus;
  beforeStart: boolean;
  overdue: boolean;
  /** Days to deadline (DATE), inclusive of today. null when not applicable / overdue. */
  daysLeft: number | null;
  /** The quota the user should aim for today (null when no deadline-based quota, e.g. overdue). */
  currentDailyTarget: number | null;
  /** Suggested routine when overdue: the original quota. */
  suggestedDailyTarget: number | null;
  todayRead: number;
  /** null before start (today's quota not active yet). */
  todayRemaining: number | null;
  /** Projected finish date assuming the quota is met (planning assumption, not a prediction). */
  projectedFinishDate: string | null;
  /** Inclusive calendar days from anchor to projected finish. */
  projectedRemainingDays: number | null;
  anchor: string;
}

export function floorPercent(read: number): number {
  if (read >= TOTAL_VERSES) return 100;
  const p = Math.floor((read / TOTAL_VERSES) * 1000) / 10;
  return Math.min(p, 99.9);
}

/** Pure tracker math (PRD §7). All dates ISO Asia/Jakarta calendar days. */
export function computeSnapshot(i: TrackerInput): TrackerSnapshot {
  const R = TOTAL_VERSES - i.versesRead;
  const percent = floorPercent(i.versesRead);
  const beforeStart = calendarDayDifference(i.startDate, i.today) > 0;
  const anchor = beforeStart ? i.startDate : i.today;

  if (R <= 0) {
    return {
      remainingVerses: 0,
      percent: 100,
      completed: true,
      status: "COMPLETED",
      beforeStart,
      overdue: false,
      daysLeft: null,
      currentDailyTarget: 0,
      suggestedDailyTarget: null,
      todayRead: i.todayRead,
      todayRemaining: 0,
      projectedFinishDate: null,
      projectedRemainingDays: null,
      anchor,
    };
  }

  const q0 = i.plannedDailyTarget;
  let currentDailyTarget: number | null;
  let daysLeft: number | null = null;
  let overdue = false;
  let suggested: number | null = null;

  if (i.mode === "DATE") {
    const left = calendarDayDifference(i.targetDate, anchor) + 1;
    if (left >= 1) {
      daysLeft = left;
      // Opening remaining of the day keeps the quota stable across same-day entries.
      const opening = !beforeStart ? R + i.todayRead : R;
      currentDailyTarget = Math.ceil(opening / left);
    } else {
      overdue = true;
      currentDailyTarget = null;
      suggested = q0;
    }
  } else {
    currentDailyTarget = q0;
    overdue = false;
    // DAILY has no fixed deadline: never "overdue".
  }

  // Quota used for forecasting
  const q = currentDailyTarget ?? q0;
  const todayRemaining = beforeStart ? null : currentDailyTarget === null ? null : Math.min(R, Math.max(0, currentDailyTarget - i.todayRead));

  // A = what can still be read "today" under the quota
  const A = beforeStart ? Math.min(R, q) : Math.min(R, Math.max(0, q - i.todayRead));
  const extraDays = A > 0 ? Math.ceil(Math.max(0, R - A) / q) : Math.ceil(R / q);
  const finish = addCalendarDays(anchor, extraDays);

  const status: EffectiveStatus = beforeStart && i.versesRead === i.baselineVersesRead ? "PLANNED" : "ACTIVE";

  return {
    remainingVerses: R,
    percent,
    completed: false,
    status,
    beforeStart,
    overdue,
    daysLeft,
    currentDailyTarget,
    suggestedDailyTarget: suggested,
    todayRead: i.todayRead,
    todayRemaining,
    projectedFinishDate: finish,
    projectedRemainingDays: calendarDayDifference(finish, anchor) + 1,
    anchor,
  };
}

/** Preview of a prospective log (client + server share this). */
export function previewLog(currentRead: number, newIndex: number) {
  const delta = newIndex - currentRead;
  const resulting = newIndex;
  return {
    kind: delta > 0 ? ("FORWARD" as const) : delta === 0 ? ("SAME" as const) : ("BACKWARD" as const),
    delta,
    resultingRead: resulting,
    resultingRemaining: TOTAL_VERSES - resulting,
    resultingPercent: floorPercent(resulting),
    completes: resulting >= TOTAL_VERSES,
  };
}

export const LARGE_JUMP_THRESHOLD = 300;
