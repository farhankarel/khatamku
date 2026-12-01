"use client";

import { useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { searchSurahs } from "@/lib/quran/aliases";
import { SURAHS, getSurah } from "@/lib/quran/metadata";

/** Accessible searchable combobox over all 114 surahs (search by number, name or spoken alias). */
export function SurahCombobox({
  value,
  onChange,
  label,
  dark = true,
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  label: string;
  dark?: boolean;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);

  const selected = value ? getSurah(value) : undefined;
  const results = useMemo(() => (query ? searchSurahs(query) : SURAHS.map((s) => s.number)), [query]);
  const shown = open ? query : selected ? `${selected.name}` : "";

  const choose = (n: number) => {
    onChange(n);
    setOpen(false);
    setQuery("");
  };

  return (
    <div
      ref={wrap}
      className="relative"
      onBlur={(e) => {
        if (!wrap.current?.contains(e.relatedTarget as Node)) {
          setOpen(false);
          setQuery("");
        }
      }}
    >
      <label htmlFor={`${uid}-input`} className={`mb-2 block text-sm ${dark ? "text-white" : "text-text-dark"}`}>
        {label}
      </label>
      <div className="on-light relative">
        <input
          id={`${uid}-input`}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${uid}-opt-${results[active]}` : undefined}
          autoComplete="off"
          placeholder="Cari surat…"
          value={shown}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && open && results[active]) {
              e.preventDefault();
              choose(results[active]!);
            } else if (e.key === "Escape") {
              setOpen(false);
              setQuery("");
            }
          }}
          className="field min-h-12 w-full rounded-xl bg-white px-4 pr-10 text-lg text-text-dark placeholder:text-text-muted/70"
        />
        <ChevronDown aria-hidden className={`pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-text-dark transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </div>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="on-light toast-in absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl bg-white py-1 text-text-dark shadow-xl"
        >
          {results.length === 0 && <li className="px-4 py-3 text-sm text-text-muted">Surat tidak ditemukan.</li>}
          {results.map((n, i) => {
            const s = SURAHS[n - 1]!;
            return (
              <li
                key={n}
                id={`${uid}-opt-${n}`}
                role="option"
                aria-selected={n === value}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(n)}
                ref={(el) => {
                  if (el && i === active && open) el.scrollIntoView?.({ block: "nearest" });
                }}
                className={`flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2 transition-colors duration-100 active:bg-brand/20 ${i === active ? "bg-surface-light" : "hover:bg-surface-light/70"} ${n === value ? "font-bold" : ""}`}
              >
                <span className="w-7 text-right text-sm text-text-muted">{n}</span>
                <span>{s.name}</span>
                <span className="ml-auto text-xs text-text-muted">{s.verseCount} ayat</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
