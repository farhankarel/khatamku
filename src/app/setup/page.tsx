"use client";

import { useRouter } from "next/navigation";
import { SetupShell } from "@/components/setup/SetupShell";
import { useSetup } from "@/components/setup/SetupProvider";
import { BookStack, CalendarBook } from "@/components/setup/Illustrations";
import { Button } from "@/components/ui/Button";
import type { Mode } from "@/lib/khatam/types";

const OPTIONS: { mode: Mode; label: string; sample: string; art: React.ReactNode }[] = [
  { mode: "DATE", label: "Tanggal Khatam", sample: "“Saya ingin khatam sebelum tanggal tertentu.”", art: <CalendarBook className="h-20 w-24" /> },
  { mode: "DAILY", label: "Bacaan Harian", sample: "“Saya sanggup membaca 10 ayat per hari.”", art: <BookStack className="h-20 w-24" /> },
];

export default function ChooseMode() {
  const router = useRouter();
  const { draft, selectMode, ready } = useSetup();
  const mode = draft.mode;

  return (
    <SetupShell
      step={1}
      title={<>Pilih mode<br />target khatam</>}
      action={
        <Button
          disabled={!ready || !mode}
          onClick={() => mode && router.push(mode === "DATE" ? "/setup/date" : "/setup/daily")}
        >
          {mode === "DAILY" ? "Lanjut Atur Target Bacaan" : "Lanjut Atur Tanggal"}
        </Button>
      }
    >
      <div role="radiogroup" aria-labelledby="page-title" className="mx-auto mt-6 grid grid-cols-2 gap-3">
        {OPTIONS.map((o) => {
          const selected = mode === o.mode;
          return (
            <label
              key={o.mode}
              className={`on-light card-press relative flex cursor-pointer flex-col items-center rounded-2xl border-2 px-3 pb-4 pt-5 text-center text-text-dark has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#9fe0a8] ${
                selected ? "border-brand bg-surface-light" : "border-white/70 bg-white"
              }`}
            >
              <input
                type="radio"
                name="mode"
                value={o.mode}
                checked={selected}
                onChange={() => selectMode(o.mode)}
                className="sr-only"
              />
              <span
                aria-hidden
                className={`absolute left-3 top-3 grid size-6 place-items-center rounded-full border-2 border-brand transition-colors duration-150 ${selected ? "bg-brand" : "bg-white"}`}
              >
                {selected && <span className="pop size-2.5 rounded-full bg-white" />}
              </span>
              <span className={selected ? "float" : ""}>{o.art}</span>
              <span className="mt-3 text-lg font-bold">{o.label}</span>
              <span className="mt-1 text-sm leading-snug text-text-muted">{o.sample}</span>
            </label>
          );
        })}
      </div>
    </SetupShell>
  );
}
