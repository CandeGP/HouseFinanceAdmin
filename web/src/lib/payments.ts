// Pagos en efectivo o transferencia, con las reglas de Android (ManualPaymentDraft y EvidencePath).
import { parseAmount } from "./transactions.ts";

export type PaymentMethod = "cash" | "transfer";

export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024; // mismo límite que el bucket
export const EVIDENCE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf",
};

export interface PaymentDraft {
  method: PaymentMethod;
  amountText: string;
  date: string;
  time: string;
  concept: string;
  counterparty: string;
  reference: string;
  categoryId: string | null;
  notes: string;
}

export type PaymentField = "concept" | "amount" | "time";

export function validatePayment(d: PaymentDraft) {
  const errors: Partial<Record<PaymentField, string>> = {};
  const concept = d.concept.trim();
  if (!concept) errors.concept = "Escribe el concepto del pago";
  const amount = parseAmount(d.amountText);
  if (amount === null) errors.amount = "Monto inválido";
  // La fecha y la hora se leen en la zona del teléfono.
  const paidAt = new Date(`${d.date}T${d.time}`);
  if (!/^\d\d:\d\d$/.test(d.time) || Number.isNaN(paidAt.getTime())) errors.time = "Elige la fecha y la hora";
  if (Object.keys(errors).length > 0) return { ok: false as const, errors };
  return {
    ok: true as const,
    value: {
      method: d.method,
      amount: amount!,
      paid_at: paidAt.toISOString(),
      concept,
      counterparty: d.counterparty.trim() || null,
      reference: d.reference.trim() || null,
      category_id: d.categoryId,
      notes: d.notes.trim() || null,
    },
  };
}

/** `<hogar>/<dueño>/<archivo>.<ext>`: las políticas de Storage exigen ese prefijo. null si el tipo no se admite. */
export function evidencePath(householdId: string, ownerId: string, fileId: string, mime: string): string | null {
  const ext = EVIDENCE_TYPES[mime];
  return ext ? `${householdId}/${ownerId}/${fileId}.${ext}` : null;
}

/** Nombres ya usados en "Pagado a": sin repetidos (ignora mayúsculas), con la escritura más reciente. */
export function distinctPayees(recentFirst: (string | null)[]): string[] {
  const seen = new Map<string, string>();
  for (const raw of recentFirst) {
    const name = raw?.trim();
    if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
