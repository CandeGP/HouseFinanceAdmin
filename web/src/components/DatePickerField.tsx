"use client";

import { useEffect, useState } from "react";
import { isoOf, isSelectable, monthGrid, shiftYearMonth } from "@/lib/calendar";
import { monthLabel, todayIso } from "@/lib/format";
import { Glyph } from "./ui";

const WEEKDAYS = ["D", "L", "M", "M", "J", "V", "S"];
const longDate = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const show = (iso: string) => longDate.format(new Date(`${iso}T00:00:00Z`)).replaceAll(".", "");

/**
 * Fila «Fecha ........ hoy» que abre un calendario en ventana (como el de Android) en lugar del selector nativo.
 * [min] y [max] son fechas AAAA-MM-DD inclusivas; los días fuera de rango no se pueden elegir.
 * Con [value] vacío muestra [empty] (p. ej. una meta sin fecha todavía).
 */
export function DatePickerField({ value, onChange, min, max, label = "Fecha", empty = "Elegir", bare = false }: {
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  label?: string;
  empty?: string;
  /** Sin borde ni fondo propios, para ir dentro de un grupo de filas. */
  bare?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value || todayIso());
  const [view, setView] = useState({ year: 2026, month: 1 });
  const today = todayIso();

  function openPicker() {
    const start = value || today;
    const [year, month] = start.split("-").map(Number);
    setDraft(start);
    setView({ year, month });
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  const key = `${view.year}-${String(view.month).padStart(2, "0")}`;
  const canGo = (delta: number) => {
    const next = shiftYearMonth(view.year, view.month, delta);
    const first = isoOf(next.year, next.month, 1);
    const last = isoOf(next.year, next.month, new Date(Date.UTC(next.year, next.month, 0)).getUTCDate());
    return isSelectable(first, min, max) || isSelectable(last, min, max);
  };
  const shown = !value ? empty : value === today ? "hoy" : show(value);
  const arrow = "grid size-10 place-items-center rounded-full disabled:opacity-30";

  return (
    <>
      <button type="button" aria-label={`${label}: ${shown}`} onClick={openPicker}
        className={`flex h-[52px] w-full items-center justify-between px-4 text-left ${bare ? "" : "rounded-2xl border border-line bg-card"}`}>
        <span className="font-semibold">{label}</span>
        <span className="text-muted">{shown}</span>
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Seleccionar fecha" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-[28px] border border-line bg-card-solid p-5 shadow-card">
            <p className="text-sm text-muted">Seleccionar fecha</p>
            <p className="mt-3 text-3xl font-semibold tracking-[-0.03em]">{show(draft)}</p>
            <div className="my-4 border-t border-line" />
            <div className="flex items-center justify-between">
              <p className="font-semibold">{monthLabel(key)}</p>
              <span className="flex">
                <button type="button" aria-label="Mes anterior" disabled={!canGo(-1)} className={arrow} onClick={() => setView(shiftYearMonth(view.year, view.month, -1))}>
                  <Glyph d="M15 6l-6 6 6 6" />
                </button>
                <button type="button" aria-label="Mes siguiente" disabled={!canGo(1)} className={arrow} onClick={() => setView(shiftYearMonth(view.year, view.month, 1))}>
                  <Glyph d="M9 6l6 6-6 6" />
                </button>
              </span>
            </div>
            <div className="mt-2 grid grid-cols-7 text-center text-sm text-muted" aria-hidden>
              {WEEKDAYS.map((d, i) => <span key={i} className="py-2">{d}</span>)}
            </div>
            {monthGrid(view.year, view.month).map((week, w) => (
              <div key={w} className="grid grid-cols-7 justify-items-center">
                {week.map((day, d) => {
                  if (day === null) return <span key={d} className="size-10" />;
                  const iso = isoOf(view.year, view.month, day);
                  const selected = iso === draft;
                  return (
                    <button key={d} type="button" disabled={!isSelectable(iso, min, max)} aria-pressed={selected} autoFocus={selected}
                      onClick={() => setDraft(iso)}
                      className={`grid size-10 place-items-center rounded-full text-[15px] disabled:opacity-30 ${selected ? "bg-accent font-bold text-on-accent" : iso === today ? "border border-accent" : ""}`}>
                      {day}
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="mt-4 flex justify-end gap-2 font-semibold text-accent">
              <button type="button" className="min-h-11 px-4" onClick={() => setOpen(false)}>Cancelar</button>
              <button type="button" className="min-h-11 px-4" onClick={() => { onChange(draft); setOpen(false); }}>Aceptar</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
