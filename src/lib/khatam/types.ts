export type Mode = "DATE" | "DAILY";

export interface PlanResult {
  mode: Mode;
  startDate: string; // YYYY-MM-DD
  targetDate: string; // deadline (DATE) or computed finish (DAILY)
  totalVerses: number;
  durationDays: number; // planned duration N
  versesPerDay: number;
  lastDayVerses: number; // final day's reading at versesPerDay pace
  projectedDays: number; // ceil(total / versesPerDay)
  projectedFinishDate: string;
}

export type EmailStatusValue = "PENDING" | "SENDING" | "ACCEPTED" | "DELIVERED" | "FAILED" | "BOUNCED";

export interface JourneySummary {
  khatamId: string;
  displayName: string;
  plan: PlanResult;
  emailStatus: EmailStatusValue;
  /** True when the server is using the development adapter: nothing is really sent. */
  emailNotSent: boolean;
}

export interface ReceiptSummary extends JourneySummary {
  email: string;
  canRetry: boolean;
  retryAfterSeconds: number;
}
