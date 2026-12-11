"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { STAGE_FIELDS, STAGE_FORMATS, type StageFormatKey } from "@/lib/rulesets";

const FIELDS = {
  advanceCount: { label: "Lolos", min: 0, max: 64, defaultValue: 4 },
  groupCount: { label: "Grup", min: 1, max: 8, defaultValue: 2 },
  swissRounds: { label: "Ronde Swiss", min: 1, max: 10, defaultValue: 3 },
};

const NAMES: Record<StageFormatKey, string> = {
  GROUP: "Fase Grup",
  LEAGUE: "Liga",
  SWISS: "Swiss",
  SINGLE_ELIMINATION: "Babak Gugur",
};

/** Nama, format, + konfigurasinya. Field yang tidak relevan tidak dirender, jadi tidak ikut terkirim. */
export function StageFields({ inputClass, children }: { inputClass: string; children: ReactNode }) {
  const [format, setFormat] = useState<StageFormatKey>("GROUP");
  const select = useRef<HTMLSelectElement>(null);
  const name = useRef<HTMLInputElement>(null);

  function pick(next: StageFormatKey) {
    // Nama yang sudah diketik sendiri tidak ditimpa: hanya nama bawaan yang ikut berganti.
    if (name.current?.value === NAMES[format]) name.current.value = NAMES[next];
    setFormat(next);
  }

  // React mereset form setelah server action; field harus ikut kembali ke format awal.
  useEffect(() => {
    const form = select.current?.form;
    const reset = () => setFormat("GROUP");
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);

  return (
    <>
      <div>
        <label className="font-display text-[10px] font-bold uppercase">Nama Tahap</label>
        <input ref={name} aria-label="Nama Tahap" name="name" required minLength={3} defaultValue={NAMES.GROUP} className={inputClass} />
      </div>
      <div>
        <label className="font-display text-[10px] font-bold uppercase">Format</label>
        <select ref={select} aria-label="Format" name="format" defaultValue="GROUP" onChange={(e) => pick(e.target.value as StageFormatKey)} className={inputClass}>
          {STAGE_FORMATS.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
      </div>
      {children}
      {STAGE_FIELDS[format].length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {STAGE_FIELDS[format].map((name) => {
            const { label, ...props } = FIELDS[name];
            return (
              <div key={name}>
                <label className="font-display text-[10px] font-bold uppercase">{label}</label>
                <input aria-label={label} name={name} type="number" className={inputClass} {...props} />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
