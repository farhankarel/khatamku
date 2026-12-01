"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { calculateDailyPlan, calculateDatePlan } from "@/lib/khatam/calculations";
import { isValidIsoDate, todayInJakarta } from "@/lib/khatam/dates";
import type { Mode, PlanResult } from "@/lib/khatam/types";
import { baselineOf, startPositionSchema, validateDateRange, versesPerDaySchema, type StartPosition } from "@/lib/khatam/validation";

export interface Draft {
  mode: Mode | null;
  startDate: string | null;
  targetDate: string | null;
  versesPerDay: number | null;
  dailySource: "preset" | "custom" | null;
  /** null until the user has made an explicit choice on step 3. */
  startPosition: StartPosition | null;
}
export interface Identity {
  useCustomName: boolean;
  displayName: string;
  email: string;
}

const EMPTY: Draft = { mode: null, startDate: null, targetDate: null, versesPerDay: null, dailySource: null, startPosition: null };
const KEY = "khatamku:draft:v1";

interface Ctx {
  ready: boolean;
  draft: Draft;
  identity: Identity;
  /** Plan as if starting from the beginning (step 2 preview and "before" comparison). */
  basePlan: PlanResult | null;
  /** Plan recalculated on remaining verses after the step-3 choice. */
  plan: PlanResult | null;
  selectMode: (m: Mode) => void;
  patchDraft: (p: Partial<Draft>) => void;
  setIdentity: (i: Partial<Identity>) => void;
  clearAll: () => void;
  /** Stable idempotency key for the current payload. Regenerated when the payload changes. */
  keyFor: (payloadJson: string) => string;
  resetKey: () => void;
}

const SetupContext = createContext<Ctx | null>(null);

function sanitize(raw: unknown): Draft {
  if (!raw || typeof raw !== "object") return EMPTY;
  const r = raw as Record<string, unknown>;
  const mode = r.mode === "DATE" || r.mode === "DAILY" ? r.mode : null;
  if (!mode) return EMPTY;
  const sp = startPositionSchema.safeParse(r.startPosition);
  const startPosition = sp.success ? sp.data : null;
  if (mode === "DATE") {
    const s = isValidIsoDate(r.startDate) ? r.startDate : null;
    const t = isValidIsoDate(r.targetDate) ? r.targetDate : null;
    const ok = s && t && validateDateRange(s, t) === null;
    return { ...EMPTY, mode, startPosition, startDate: s && validateDateRange(s, null) !== "START_PAST" ? s : null, targetDate: ok ? t : null };
  }
  const v = versesPerDaySchema.safeParse(r.versesPerDay);
  return {
    ...EMPTY,
    mode,
    startPosition,
    versesPerDay: v.success ? v.data : null,
    dailySource: v.success && (r.dailySource === "preset" || r.dailySource === "custom") ? r.dailySource : null,
  };
}

export function derivePlan(d: Draft, baseline = 0): PlanResult | null {
  if (baseline >= 6236) return null;
  if (d.mode === "DATE") {
    if (!d.startDate || !d.targetDate || validateDateRange(d.startDate, d.targetDate) !== null) return null;
    return calculateDatePlan(d.startDate, d.targetDate, baseline);
  }
  if (d.mode === "DAILY" && d.versesPerDay && versesPerDaySchema.safeParse(d.versesPerDay).success) {
    return calculateDailyPlan(todayInJakarta(), d.versesPerDay, baseline);
  }
  return null;
}

export function SetupProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  // Name/email live in memory only (never persisted).
  const [identity, setIdentityState] = useState<Identity>({ useCustomName: false, displayName: "", email: "" });
  const keyRef = useRef<{ key: string; payload: string } | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from sessionStorage after mount (SSR-safe)
      if (raw) setDraft(sanitize(JSON.parse(raw)));
    } catch {
      /* storage unavailable: start fresh */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(draft));
    } catch {
      /* ignore */
    }
  }, [draft, ready]);

  const selectMode = useCallback((mode: Mode) => {
    // Switching modes invalidates the inactive mode's inputs.
    setDraft((d) => (d.mode === mode ? d : { ...EMPTY, mode, startPosition: d.startPosition }));
  }, []);
  const patchDraft = useCallback((p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p })), []);
  const setIdentity = useCallback((i: Partial<Identity>) => setIdentityState((s) => ({ ...s, ...i })), []);
  const resetKey = useCallback(() => {
    keyRef.current = null;
  }, []);
  const clearAll = useCallback(() => {
    setDraft(EMPTY);
    setIdentityState({ useCustomName: false, displayName: "", email: "" });
    keyRef.current = null;
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }, []);
  const keyFor = useCallback((payload: string) => {
    if (!keyRef.current || keyRef.current.payload !== payload) {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      const key = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      keyRef.current = { key, payload };
    }
    return keyRef.current.key;
  }, []);

  const basePlan = useMemo(() => derivePlan(draft, 0), [draft]);
  const plan = useMemo(() => (draft.startPosition ? derivePlan(draft, baselineOf(draft.startPosition)) : null), [draft]);

  const value = useMemo<Ctx>(
    () => ({ ready, draft, identity, basePlan, plan, selectMode, patchDraft, setIdentity, clearAll, keyFor, resetKey }),
    [ready, draft, identity, basePlan, plan, selectMode, patchDraft, setIdentity, clearAll, keyFor, resetKey],
  );
  return <SetupContext.Provider value={value}>{children}</SetupContext.Provider>;
}

export function useSetup(): Ctx {
  const c = useContext(SetupContext);
  if (!c) throw new Error("useSetup must be used inside SetupProvider");
  return c;
}
