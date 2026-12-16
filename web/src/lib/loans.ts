// Préstamos, amigos, dividir cobros y posibles duplicados, con las reglas de Android
// (Loans, Friends, Split y DuplicateCandidates).
import { merchantSimilarity } from "./statement.ts";
import { parseAmount } from "./transactions.ts";

export interface Loan {
  id: string;
  owner_id: string;
  person: string;
  direction: "lent" | "borrowed";
  amount: number;
  occurred_on: string;
  method: "cash" | "transfer";
  note: string | null;
  forgiven_at: string | null;
}

export interface Repayment {
  id: string;
  owner_id: string;
  loan_id: string;
  amount: number;
  paid_on: string;
  method: "cash" | "transfer";
  note: string | null;
}

export interface LoanView {
  loan: Loan;
  repayments: Repayment[];
  repaid: number;
  remaining: number;
  state: "open" | "settled" | "forgiven";
}

// En centavos para no arrastrar errores de punto flotante.
const cents = (n: number) => Math.round(Number(n) * 100);

export function loanViews(loans: Loan[], repayments: Repayment[]): LoanView[] {
  return loans.map((loan) => {
    const mine = repayments.filter((r) => r.loan_id === loan.id);
    const repaid = mine.reduce((sum, r) => sum + cents(r.amount), 0);
    const remaining = Math.max(0, cents(loan.amount) - repaid);
    const state = loan.forgiven_at ? "forgiven" : remaining === 0 ? "settled" : "open";
    return { loan, repayments: mine, repaid: repaid / 100, remaining: remaining / 100, state };
  });
}

export function loanTotals(views: LoanView[]) {
  const sum = (direction: Loan["direction"]) =>
    views.filter((v) => v.state === "open" && v.loan.direction === direction).reduce((t, v) => t + cents(v.remaining), 0) / 100;
  return { owedToYou: sum("lent"), youOwe: sum("borrowed") };
}

/** Una persona con la que llevas cuentas. `net` positivo = te debe; negativo = le debes. */
export interface Friend {
  name: string;
  net: number;
  openLoans: number;
  lastActivity: string;
  isPartner: boolean;
  loans: LoanView[];
}

const normalize = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "");

export function friends(views: LoanView[], partnerNames: string[]): Friend[] {
  const partners = new Set(partnerNames.map(normalize));
  const groups = new Map<string, LoanView[]>();
  for (const view of views) {
    const key = view.loan.person.trim().toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), view]);
  }
  return [...groups.values()]
    .map((loans) => {
      const open = loans.filter((v) => v.state === "open");
      const net = open.reduce((t, v) => t + (v.loan.direction === "lent" ? 1 : -1) * cents(v.remaining), 0) / 100;
      const dates = loans.flatMap((v) => [v.loan.occurred_on, ...v.repayments.map((r) => r.paid_on)]).sort();
      const name = loans[0].loan.person.trim();
      return { name, net, openLoans: open.length, lastActivity: dates[dates.length - 1], isPartner: partners.has(normalize(name)), loans };
    })
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net) || a.name.localeCompare(b.name));
}

export type FriendFilter = "all" | "owesYou" | "youOwe" | "settled";

export const filterFriends = (list: Friend[], filter: FriendFilter, query: string) =>
  list.filter((f) =>
    (filter === "all" || (filter === "owesYou" ? f.net > 0 : filter === "youOwe" ? f.net < 0 : f.openLoans === 0)) &&
    normalize(f.name).includes(normalize(query)));

/** Lo abierto que registraste tú; los préstamos de otra persona no se tocan. */
export const settlementPlan = (friend: Friend, uid: string) =>
  friend.loans.filter((v) => v.state === "open" && v.loan.owner_id === uid && v.remaining > 0);

export function reminderText(friend: Friend, money: (n: number) => string): string | null {
  if (friend.net <= 0) return null;
  const notes = friend.loans.filter((v) => v.state === "open" && v.loan.direction === "lent").flatMap((v) => v.loan.note ?? []);
  return `Hola ${friend.name}, te recuerdo que me debes ${money(friend.net)}${notes.length ? ` (${notes.join("; ")})` : ""}. ¡Gracias!`;
}

export function ageLabel(since: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(since)) / 86_400_000);
  return days === 0 ? "hoy" : days === 1 ? "ayer" : `hace ${days} días`;
}

export function validateLoan(person: string, amountText: string, date: string, today: string) {
  if (!person.trim()) return { ok: false as const, error: "Escribe con quién" };
  const amount = parseAmount(amountText);
  if (amount === null) return { ok: false as const, error: "Monto inválido" };
  if (date > today) return { ok: false as const, error: "La fecha no puede ser futura" };
  return { ok: true as const, person: person.trim(), amount };
}

/** `remaining` es el tope; al editar un abono debe incluir lo que ese abono ya cubría. */
export function validateRepayment(amountText: string, remaining: number, date: string, today: string, money: (n: number) => string) {
  const amount = parseAmount(amountText);
  if (amount === null) return { ok: false as const, error: "Monto inválido" };
  if (cents(amount) > cents(remaining)) return { ok: false as const, error: `Es más de lo que falta (${money(remaining)})` };
  if (date > today) return { ok: false as const, error: "La fecha no puede ser futura" };
  return { ok: true as const, amount };
}

/** Con la parte de la pareja vacía se divide a la mitad. */
export function validateSplit(concept: string, totalText: string, shareText: string) {
  if (!concept.trim()) return { ok: false as const, error: "Escribe qué se pagó" };
  const total = parseAmount(totalText);
  if (total === null) return { ok: false as const, error: "Monto inválido" };
  const share = shareText.trim() ? parseAmount(shareText) : Math.round(cents(total) / 2) / 100;
  if (share === null) return { ok: false as const, error: "Monto inválido" };
  if (share > total) return { ok: false as const, error: "No puede ser mayor al total" };
  return { ok: true as const, concept: concept.trim(), total, share };
}

export interface DuplicateTx {
  id: string;
  card_id: string | null;
  merchant: string;
  amount: number;
  occurred_at: string;
  status: string;
  source: string;
  payment_mode: string;
}

const MAX_DAYS_APART = 3;

export const pairKey = (a: DuplicateTx, b: DuplicateTx) => [a.id, b.id].sort().join("|");

/**
 * Mismo monto y tarjeta, fechas cercanas y comercio parecido, y además de fuentes distintas o uno a meses:
 * dos cargos iguales de la misma fuente casi siempre son compras reales repetidas.
 */
export function findDuplicates<T extends DuplicateTx>(txs: T[]): [T, T][] {
  const day = (t: T) => Date.parse(t.occurred_at.slice(0, 10)) / 86_400_000;
  const ordered = txs.filter((t) => t.status === "confirmed" && t.card_id).sort((a, b) => day(a) - day(b) || a.id.localeCompare(b.id));
  return ordered.flatMap((a, i) =>
    ordered.slice(i + 1)
      .filter((b) => day(b) - day(a) <= MAX_DAYS_APART && a.card_id === b.card_id && cents(a.amount) === cents(b.amount) &&
        (a.source !== b.source || a.payment_mode !== b.payment_mode) && merchantSimilarity(a.merchant, b.merchant) >= 0.5)
      .map((b): [T, T] => [a, b]),
  );
}
