import { z } from "zod";
import { DEFAULT_DISPLAY_NAME, MAX_NAME_LENGTH, TOTAL_VERSES } from "./constants";
import { isValidPosition, globalIndex } from "../quran/position";
import { isValidIsoDate, maxSupportedDate, todayInJakarta, calendarDayDifference } from "./dates";

export const isoDate = z.string().refine(isValidIsoDate, "Tanggal tidak valid.");

export const emailSchema = z
  .string("Email wajib diisi.")
  .trim()
  .min(1, "Email wajib diisi.")
  .max(254, "Email terlalu panjang.")
  .regex(/^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/, "Format email tidak valid.")
  .transform((v) => v.toLowerCase());

export const versesPerDaySchema = z
  .number("Masukkan angka bulat.")
  .int("Masukkan angka bulat.")
  .min(1, "Minimal 1 ayat per hari.")
  .max(TOTAL_VERSES, `Maksimal ${TOTAL_VERSES.toLocaleString("id-ID")} ayat per hari.`);

export const startPositionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("BEGINNING") }).strict(),
  z
    .object({ type: z.literal("RESUME"), surahNumber: z.number().int(), ayahNumber: z.number().int() })
    .strict()
    .refine((v) => isValidPosition(v.surahNumber, v.ayahNumber), { message: "Surat atau ayat tidak valid.", path: ["ayahNumber"] })
    .refine((v) => !isValidPosition(v.surahNumber, v.ayahNumber) || globalIndex(v.surahNumber, v.ayahNumber) < TOTAL_VERSES, {
      message: "Bacaan ini sudah selesai. Untuk perjalanan baru, pilih mulai dari awal atau ubah posisi terakhir.",
      path: ["ayahNumber"],
    }),
]);
export type StartPosition = z.infer<typeof startPositionSchema>;

/** Verses already read for a start position (0 for BEGINNING). */
export function baselineOf(p: StartPosition): number {
  return p.type === "BEGINNING" ? 0 : globalIndex(p.surahNumber, p.ayahNumber);
}

const identity = {
  startPosition: startPositionSchema.default({ type: "BEGINNING" }),
  useCustomName: z.boolean(),
  displayName: z.string().optional(),
  email: emailSchema,
};

const dateBody = z
  .object({
    mode: z.literal("DATE"),
    startDate: isoDate,
    targetDate: isoDate,
    ...identity,
  })
  .strict();

const dailyBody = z
  .object({
    mode: z.literal("DAILY"),
    versesPerDay: versesPerDaySchema,
    ...identity,
  })
  .strict();

export const createJourneySchema = z
  .discriminatedUnion("mode", [dateBody, dailyBody])
  .superRefine((v, ctx) => {
    if (v.useCustomName) {
      const name = (v.displayName ?? "").trim();
      if ([...name].length > MAX_NAME_LENGTH) {
        ctx.addIssue({ code: "custom", path: ["displayName"], message: `Maksimal ${MAX_NAME_LENGTH} karakter.` });
      }
    } else if (v.displayName !== undefined && v.displayName.trim() !== "") {
      ctx.addIssue({ code: "custom", path: ["displayName"], message: "Nama tidak diperlukan." });
    }
  });

/** Input shape: `startPosition` may be omitted by legacy (v1) clients and defaults to BEGINNING. */
export type CreateJourneyInput = z.input<typeof createJourneySchema>;
export const BEGINNING: StartPosition = { type: "BEGINNING" };

export function resolveDisplayName(input: { useCustomName: boolean; displayName?: string }): {
  displayName: string;
  isAnonymous: boolean;
} {
  const custom = input.useCustomName ? (input.displayName ?? "").trim() : "";
  if (custom === "") return { displayName: DEFAULT_DISPLAY_NAME, isAnonymous: true };
  return { displayName: custom, isAnonymous: false };
}

export type DateRangeError = "START_REQUIRED" | "START_PAST" | "TARGET_REQUIRED" | "TARGET_BEFORE_START" | "OUT_OF_RANGE";

/** Shared client/server rule set for DATE mode ranges. */
export function validateDateRange(
  startDate: string | null | undefined,
  targetDate: string | null | undefined,
  today: string = todayInJakarta(),
): DateRangeError | null {
  if (!startDate || !isValidIsoDate(startDate)) return "START_REQUIRED";
  if (calendarDayDifference(startDate, today) < 0) return "START_PAST";
  if (!targetDate || !isValidIsoDate(targetDate)) return "TARGET_REQUIRED";
  if (calendarDayDifference(targetDate, startDate) < 0) return "TARGET_BEFORE_START";
  const max = maxSupportedDate(today);
  if (calendarDayDifference(targetDate, max) > 0) return "OUT_OF_RANGE";
  return null;
}

export const DATE_RANGE_MESSAGES: Record<DateRangeError, string> = {
  START_REQUIRED: "Pilih tanggal mulai.",
  START_PAST: "Tanggal mulai tidak boleh sebelum hari ini.",
  TARGET_REQUIRED: "Pilih tanggal selesai.",
  TARGET_BEFORE_START: "Tanggal selesai harus sama atau setelah tanggal mulai.",
  OUT_OF_RANGE: "Tanggal selesai terlalu jauh. Maksimal 100 tahun dari sekarang.",
};
