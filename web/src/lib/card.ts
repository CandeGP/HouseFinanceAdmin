// Alta, edición y pago de tarjetas con las reglas de Android (CardDraft y CardPayments).
import { parseAmount } from "./transactions.ts";

export type CardKind = "credit" | "debit";
export const CARD_BRANDS = [["visa", "Visa"], ["mastercard", "Mastercard"], ["amex", "Amex"]] as const;
export const CARD_COLORS = [
  "#375390", "#459AF8", "#0F9D8A", "#2E7D32", "#F59E0B", "#EA580C", "#DC2626", "#DB2777", "#7C3AED", "#475569",
];

export interface CardDraft {
  kind: CardKind;
  brand: string | null;
  name: string;
  bank: string;
  last4: string;
  limitText: string;
  cutoffText: string;
  dueText: string;
  budgetText: string;
  color: string | null;
  hasCashback: boolean;
}

export type CardField = "name" | "bank" | "last4" | "limit" | "cutoff" | "due" | "budget";

const day = (text: string): number | null => {
  const n = /^\d{1,2}$/.test(text.trim()) ? Number(text.trim()) : 0;
  return n >= 1 && n <= 31 ? n : null;
};

export function validateCard(d: CardDraft) {
  const errors: Partial<Record<CardField, string>> = {};
  const debit = d.kind === "debit";
  if (!d.name.trim()) errors.name = "Ponle un nombre a la tarjeta";
  if (!d.bank.trim()) errors.bank = "Escribe el banco";
  if (!/^\d{4}$/.test(d.last4.trim())) errors.last4 = "Deben ser 4 dígitos";
  // Débito no tiene límite, corte ni pago: no se piden y se guardan valores neutros.
  const limit = debit ? 0 : parseAmount(d.limitText);
  if (limit === null) errors.limit = "Límite de crédito inválido";
  const cutoff = debit ? 1 : day(d.cutoffText);
  if (cutoff === null) errors.cutoff = "Día entre 1 y 31";
  const due = debit ? 1 : day(d.dueText);
  if (due === null) errors.due = "Día entre 1 y 31";
  const budget = d.budgetText.trim() ? parseAmount(d.budgetText) : null;
  if (d.budgetText.trim() && budget === null) errors.budget = "Presupuesto inválido (déjalo vacío para quitarlo)";
  if (Object.keys(errors).length > 0) return { ok: false as const, errors };
  return {
    ok: true as const,
    value: {
      name: d.name.trim(),
      bank: d.bank.trim(),
      last4: d.last4.trim(),
      credit_limit: limit!,
      cutoff_day: cutoff!,
      due_day: due!,
      monthly_budget: budget,
      color: d.color?.toUpperCase() ?? null,
      has_cashback: d.hasCashback,
      kind: d.kind,
      brand: d.brand,
    },
  };
}

export type Destination = "cycle" | "next_cycle" | "capital";

/** Primero cubre lo que falta del corte cerrado; lo que sobra va a donde elija la persona. */
export function splitPayment(amount: number, remaining: number, excessTo: Destination) {
  const toCycle = Math.min(amount, Math.max(remaining, 0));
  const excess = Math.round((amount - toCycle) * 100) / 100;
  const parts: { amount: number; destination: Destination }[] = [];
  if (toCycle > 0) parts.push({ amount: toCycle, destination: "cycle" });
  if (excess > 0) parts.push({ amount: excess, destination: excessTo });
  return parts;
}

/**
 * Instante del pago: hoy usa la hora actual y un día anterior el mediodía. Al editar se conserva
 * la hora original si el día no cambió.
 */
export function paidInstant(date: string, today: string, now: Date, original?: string): string {
  if (original) {
    const sameDay = new Date(`${date}T00:00`).toDateString() === new Date(original).toDateString();
    if (sameDay) return original;
  }
  return date === today ? now.toISOString() : new Date(`${date}T12:00`).toISOString();
}

/** Texto oscuro sobre colores claros (amarillo, naranja) y blanco sobre los oscuros, para que siempre se lea. */
export function inkFor(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? "#1A1442" : "#FFFFFF";
}

/** Días que faltan para el próximo corte (0 = hoy); en meses cortos el corte cae el último día. */
export function daysUntilCut(today: string, cutoffDay: number): number {
  const [y, m, d] = today.split("-").map(Number);
  const cutIn = (year: number, month: number) => Date.UTC(year, month - 1, Math.min(cutoffDay, new Date(Date.UTC(year, month, 0)).getUTCDate()));
  const thisMonth = cutIn(y, m);
  const next = thisMonth >= Date.UTC(y, m - 1, d) ? thisMonth : m === 12 ? cutIn(y + 1, 1) : cutIn(y, m + 1);
  return Math.round((next - Date.UTC(y, m - 1, d)) / 86_400_000);
}
