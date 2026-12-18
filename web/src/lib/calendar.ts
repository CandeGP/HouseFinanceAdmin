// Cuadrícula de un mes para el selector de fecha (semana de domingo a sábado, como el calendario de Android).
const pad = (n: number) => String(n).padStart(2, "0");

export const isoOf = (year: number, month: number, day: number): string => `${year}-${pad(month)}-${pad(day)}`;

/** Semanas del mes: cada celda es el día del mes o null para los huecos antes del 1 y después del último. */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const lead = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** Un día se puede elegir si está entre [min] y [max] (ambos opcionales, inclusive). */
export const isSelectable = (iso: string, min?: string, max?: string): boolean =>
  (!min || iso >= min) && (!max || iso <= max);

/** Mes anterior o siguiente de (año, mes). */
export function shiftYearMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}
