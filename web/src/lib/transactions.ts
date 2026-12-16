// Reglas de los gastos, iguales a las de Android (TransactionDraft, TransactionFilter y FormSuggestions).
// Funciones puras para probarlas sin navegador.

export type TxSort = "date" | "highest" | "lowest";
export type PaymentMode = "contado" | "msi";

export const SORT_LABELS: Record<TxSort, string> = { date: "Fecha", highest: "Mayor gasto", lowest: "Menor gasto" };
export const TOP_SUGGESTIONS = 3;
export const SUGGESTION_LOOKBACK_DAYS = 90;
export const NO_CATEGORY_LABEL = "Sin categoría";

const MAX_AMOUNT = 9_999_999_999.99; // numeric(12,2)

/** Acepta "1234.5", "$1,234.50", " 99 " y "12,50" (teclado con coma decimal). null si no es un monto positivo. */
export function parseAmount(text: string): number | null {
  const bare = text.replace(/[$\s]/g, "");
  // Una sola coma con 1 o 2 cifras detrás es decimal: los miles siempre llevan 3.
  const cleaned = /^\d+,\d{1,2}$/.test(bare) ? bare.replace(",", ".") : bare.replaceAll(",", "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Math.round((Number(cleaned) + Number.EPSILON) * 100) / 100;
  return value > 0 && value <= MAX_AMOUNT ? value : null;
}

export interface Draft {
  merchant: string;
  amountText: string;
  date: string;
  cardId: string | null;
  categoryId: string | null;
  mode: PaymentMode;
  installmentsText: string;
  installmentNumberText: string;
  notes: string;
}

/** Columnas de public.transactions que escribe el formulario. */
export interface TxValues {
  merchant: string;
  amount: number;
  occurred_at: string;
  card_id: string;
  category_id: string | null;
  payment_mode: PaymentMode;
  installments: number | null;
  installment_number: number | null;
  notes: string | null;
}

export type DraftField = "merchant" | "amount" | "date" | "card" | "installments" | "installmentNumber";
export type DraftResult = { ok: true; value: TxValues } | { ok: false; errors: Partial<Record<DraftField, string>> };

const wholeNumber = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

export function validateDraft(d: Draft): DraftResult {
  const errors: Partial<Record<DraftField, string>> = {};
  const merchant = d.merchant.trim();
  if (!merchant) errors.merchant = "Escribe el comercio";
  const amount = parseAmount(d.amountText);
  if (amount === null) errors.amount = "Monto inválido";
  if (!d.date) errors.date = "Elige la fecha";
  if (!d.cardId) errors.card = "Selecciona una tarjeta";

  let installments: number | null = null;
  let installmentNumber: number | null = null;
  if (d.mode === "msi") {
    installments = wholeNumber(d.installmentsText);
    if (installments === null || installments < 2) {
      errors.installments = "Indica 2 o más mensualidades";
    } else {
      // 0 = la primera mensualidad cae en el corte siguiente (algunos bancos, p. ej. Plata).
      installmentNumber = d.installmentNumberText.trim() === "" ? 1 : wholeNumber(d.installmentNumberText);
      if (installmentNumber === null || installmentNumber > installments) {
        errors.installmentNumber = `Debe estar entre 0 y ${installments}`;
      }
    }
  }

  if (Object.keys(errors).length > 0 || amount === null || !d.cardId) return { ok: false, errors };
  return {
    ok: true,
    value: {
      merchant,
      amount,
      occurred_at: d.date,
      card_id: d.cardId,
      category_id: d.categoryId,
      payment_mode: d.mode,
      installments,
      installment_number: installmentNumber,
      notes: d.notes.trim() || null,
    },
  };
}

interface Row {
  amount: number;
  occurred_at: string;
  card_id: string | null;
  status: string;
}

/** Cuánto suman los gastos confirmados de cada día (el mismo criterio que el total del mes). */
export function dayTotals(items: Row[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const t of items) if (t.status === "confirmed") totals[t.occurred_at] = (totals[t.occurred_at] ?? 0) + t.amount;
  return totals;
}

/** Gastos de una sola tarjeta (null = todas), ordenados; a igual monto gana el más reciente. */
export function filterAndSort<T extends Row>(items: T[], cardId: string | null, sort: TxSort): T[] {
  const byCard = cardId === null ? items : items.filter((t) => t.card_id === cardId);
  const newest = [...byCard].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  if (sort === "highest") return newest.sort((a, b) => b.amount - a.amount);
  if (sort === "lowest") return newest.sort((a, b) => a.amount - b.amount);
  return newest;
}

/** Los ids más repetidos (los nulos no cuentan); con empate gana el que aparece primero. */
export function mostUsedIds(used: (string | null)[], limit = TOP_SUGGESTIONS): string[] {
  const counts = new Map<string, number>();
  for (const id of used) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
}

const STARTER_ICONS = ["cart", "utensils", "fuel"];

/** Categorías ofrecidas de entrada: las más usadas y, si faltan, súper, comida, gasolina y luego las demás. */
export function suggestedCategoryIds(used: (string | null)[], all: { id: string; icon: string | null }[]): string[] {
  const top = mostUsedIds(used).filter((id) => all.some((c) => c.id === id));
  const starters = STARTER_ICONS.flatMap((icon) => all.find((c) => c.icon === icon)?.id ?? []);
  return [...new Set([...top, ...starters, ...all.map((c) => c.id)])].slice(0, TOP_SUGGESTIONS);
}

const EMOJI: Record<string, string> = {
  fuel: "⛽", utensils: "🍽️", coffee: "☕", cart: "🛒", gamepad: "🎮", shirt: "👕", package: "📦", repeat: "🔁",
  heart: "❤️", car: "🚗", home: "🏠", book: "📚", plane: "✈️", paw: "🐾", gift: "🎁",
};

export const categoryEmoji = (icon: string | null | undefined): string => EMOJI[icon ?? ""] ?? "🏷️";

export function merchantKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/\p{Mn}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replaceAll("merpago", "mercadopago")
    .replaceAll("mpago", "mercadopago");
}

const MIN_MERCHANT_CHARS = 3;

/** El gasto más reciente en el mismo comercio; [history] va con lo más reciente primero. */
export function suggestForMerchant<T extends { merchant: string }>(merchant: string, history: T[]): T | undefined {
  const key = merchantKey(merchant);
  return key.length < MIN_MERCHANT_CHARS ? undefined : history.find((t) => merchantKey(t.merchant) === key);
}

/** Total y porcentaje por grupo, de mayor a menor (solo lo confirmado). */
export function spendingBy<T extends { amount: number; status: string }>(
  items: T[],
  labelOf: (item: T) => string,
): { label: string; total: number; pct: number }[] {
  const totals = new Map<string, number>();
  let grand = 0;
  for (const t of items) {
    if (t.status !== "confirmed") continue;
    const label = labelOf(t);
    totals.set(label, (totals.get(label) ?? 0) + t.amount);
    grand += t.amount;
  }
  return [...totals]
    .map(([label, total]) => ({ label, total, pct: grand > 0 ? (total / grand) * 100 : 0 }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}

export function spendingByCategory(
  items: { amount: number; status: string; category_id: string | null }[],
  categories: { id: string; name: string }[],
) {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return spendingBy(items, (t) => names.get(t.category_id ?? "") ?? NO_CATEGORY_LABEL);
}
