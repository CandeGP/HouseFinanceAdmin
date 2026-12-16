// Presupuestos por categoría y comparación mes contra mes, igual que Android (CategoryBudgets y Reports).

export const BUDGET_WARNING_PCT = 80;

export type BudgetLevel = "none" | "ok" | "near" | "over";

export const budgetLevel = (spent: number, budget: number | null): BudgetLevel => {
  if (budget === null) return "none";
  if (spent > budget) return "over";
  return spent >= (budget * BUDGET_WARNING_PCT) / 100 ? "near" : "ok";
};

/** Primero las que tienen presupuesto (la más usada arriba), luego las demás por gasto. */
export function sortBudgetRows<T extends { name: string; spent: number; budget: number | null }>(rows: T[]): T[] {
  const pct = (r: T) => (r.budget === null ? 0 : r.spent / r.budget);
  return [...rows].sort(
    (a, b) =>
      Number(a.budget === null) - Number(b.budget === null) ||
      pct(b) - pct(a) ||
      b.spent - a.spent ||
      a.name.localeCompare(b.name),
  );
}

export interface TrendRow { label: string; current: number; previous: number }

/** Junta dos cortes de gasto por nombre; lo más grande del periodo actual va arriba. */
export function trendRows(current: { label: string; total: number }[], previous: { label: string; total: number }[]): TrendRow[] {
  const now = new Map(current.map((s) => [s.label, s.total]));
  const before = new Map(previous.map((s) => [s.label, s.total]));
  return [...new Set([...now.keys(), ...before.keys()])]
    .map((label) => ({ label, current: now.get(label) ?? 0, previous: before.get(label) ?? 0 }))
    .sort((a, b) => b.current - a.current || b.previous - a.previous || a.label.localeCompare(b.label));
}

/** "+12%", "-8%" o "nuevo" (sin gasto antes); null si no cambió. */
export function changeLabel(row: TrendRow): string | null {
  const delta = row.current - row.previous;
  if (Math.abs(delta) < 0.005) return null;
  if (row.previous <= 0) return "nuevo";
  const pct = Math.round((delta / row.previous) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}

export interface Range { from: string; to: string }

/** Lo que va del mes y el mismo tramo del mes anterior (si el día no existe, hasta el último). */
export function monthToDateRanges(today: string): { current: Range; previous: Range } {
  const [y, m, d] = today.split("-").map(Number);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const lastPrevious = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  return {
    current: { from: iso(new Date(Date.UTC(y, m - 1, 1))), to: today },
    previous: {
      from: iso(new Date(Date.UTC(y, m - 2, 1))),
      to: iso(new Date(Date.UTC(y, m - 2, Math.min(d, lastPrevious)))),
    },
  };
}
