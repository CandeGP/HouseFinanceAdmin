// Lee el texto de un estado de cuenta y lo concilia con lo registrado. Traducción fiel de Android
// (StatementParser, Reconciliation y CardPaymentDetection): si cambia allá, cambia aquí.

export interface StatementSummary {
  bank: string | null;
  cardLast4: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  cutoffDate: string;
  dueDate: string | null;
  creditLimit: number | null;
  payNoInterest: number | null;
  minimumPayment: number | null;
}

/** `amount` > 0 es cargo y < 0 es abono. Las fechas son ISO "YYYY-MM-DD". */
export interface Movement {
  operationDate: string;
  chargeDate: string | null;
  description: string;
  amount: number;
  cardLast4: string | null;
  /** Mensualidad de una compra a meses: ya está representada en la tabla de MSI. */
  isInstallmentCharge: boolean;
}

export interface Installment {
  purchaseDate: string;
  description: string;
  originalAmount: number;
  pendingBalance: number;
  requiredPayment: number;
  current: number;
  total: number;
}

export interface ParsedStatement { summary: StatementSummary; movements: Movement[]; installments: Installment[] }

const MONTHS: Record<string, number> = {
  ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, sept: 9, set: 9, oct: 10, nov: 11, dic: 12,
};

const DATE_SRC = String.raw`(?:\d{4}-\d{2}-\d{2}|\d{1,2}[-\s][A-Za-zÁÉÍÓÚáéíóú0]{3,5}\.?[-\s]\d{4})`;
const MONEY_SRC = String.raw`\$\s*[\d,]+\.\d{2}`;
const SIGN_SRC = String.raw`[+\-−–—]`;

const stripAccents = (s: string) => s.normalize("NFD").replace(/\p{Mn}+/gu, "");

function isoDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
}

export function parseStatementDate(text: string): string | null {
  const t = text.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (iso) return isoDate(+iso[1], +iso[2], +iso[3]);
  const m = /^(\d{1,2})[-\s]([A-Za-zÁÉÍÓÚáéíóú0]+)\.?[-\s](\d{4})$/.exec(t);
  if (!m) return null;
  // Confusiones típicas del OCR en el mes: "0ct" y "Qct" por "Oct".
  const month = MONTHS[stripAccents(m[2]).toLowerCase().replace(/[0q]/g, "o")];
  return month ? isoDate(+m[3], month, +m[1]) : null;
}

const money = (s: string): number => Number(s.replace(/[$,]/g, "").trim());

function detectBank(text: string): string | null {
  if (/RappiCard/i.test(text)) return "Rappi";
  // El estado de BBVA compara tarjetas y menciona "bancoplata": su razón social manda.
  if (/BBVA M[eé]xico/i.test(text)) return "BBVA";
  if (/Plata Card|bancoplata/i.test(text)) return "Plata";
  if (/BBVA/i.test(text)) return "BBVA";
  if (/Tarjeta de Cr[eé]dito Nu\b/i.test(text)) return "Nu";
  if (/Santander/i.test(text)) return "Santander";
  if (/Banamex/i.test(text)) return "Banamex";
  return null;
}

// Nota al pie pegada a la etiqueta ("pago1"); el lookahead evita comerse el inicio de un número mayor.
const FOOTNOTE = String.raw`(?:\d(?![\d-]))?`;
const L_LIKE = "[lI|1]";

function findDate(text: string, label: string): string | null {
  const found = new RegExp(`(?:${label})\\W*${FOOTNOTE}\\W*(?:[A-Za-zÁÉÍÓÚáéíóú]+,\\s*)?(${DATE_SRC})`, "i").exec(text);
  return found ? parseStatementDate(found[1]) : null;
}

// En BBVA la fecha puede quedar un renglón arriba de su etiqueta.
function findDateAbove(text: string, label: string): string | null {
  const found = new RegExp(`(${DATE_SRC})[ \\t]*\\r?\\n[ \\t]*${label}:[ \\t]*$`, "im").exec(text);
  return found ? parseStatementDate(found[1]) : null;
}

function findMoney(text: string, label: string): number | null {
  const found = new RegExp(`(?:${label})\\W*${FOOTNOTE}\\W*(${MONEY_SRC})`, "im").exec(text);
  return found ? money(found[1]) : null;
}

function findCardLast4(text: string): string | null {
  const full = /N[uú]mero de tarjeta:?[ \t]*([*Xx\d \t-]*)(\d{4})\b/i.exec(text);
  if (full) return full[2];
  return /Tarjeta titular:?\s*\[?[Xx*#\s-]{4,}(\d{4})/i.exec(text)?.[1] ?? null;
}

function parseSummary(text: string): StatementSummary | null {
  const cutoffDate = findDate(text, "Fecha de corte");
  if (!cutoffDate) return null;
  const period = new RegExp(`Periodo:?\\s*(${DATE_SRC})\\s+al\\s+(${DATE_SRC})`, "i").exec(text);
  return {
    bank: detectBank(text),
    cardLast4: findCardLast4(text),
    periodStart: period ? parseStatementDate(period[1]) : null,
    periodEnd: period ? parseStatementDate(period[2]) : null,
    cutoffDate,
    dueDate: findDate(text, `Fecha ${L_LIKE}[ií]mite de pago`) ?? findDateAbove(text, `Fecha ${L_LIKE}[ií]mite de pago`),
    creditLimit: findMoney(text, `${L_LIKE}[ií]mite de cr[eé]dito`),
    payNoInterest: findMoney(text, String.raw`Pago para no generar\s+intereses`),
    minimumPayment: findMoney(text, String.raw`^Pago m[ií]nimo(?!\s*\+)`),
  };
}

const MOVEMENT_LINE = new RegExp(String.raw`^(${DATE_SRC})\s+(${DATE_SRC})\s+(.+?)\s+(?:(${SIGN_SRC})\s*)?\$\s*([\d,]+\.\d{2})\s*$`);
const AMOUNT = String.raw`(\$\s*[\d,]+\.\d{2})`;
const COUNT = String.raw`\s+(\d{1,2})\s*(?:de|/)\s*(\d{1,2})\s+[\d.]+\s*%`;
const INSTALLMENT_LINE = new RegExp(String.raw`^(${DATE_SRC})\s+(.+?)\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}${COUNT}$`, "i");
// Compras a meses CON intereses (BBVA): original, pendiente, interés, IVA y requerido.
const INTEREST_INSTALLMENT_LINE = new RegExp(
  String.raw`^(${DATE_SRC})\s+(.+?)\s+${AMOUNT}\s+${AMOUNT}\s+\$\s*[\d,]+\.\d{2}\s+\$\s*[\d,]+\.\d{2}\s+${AMOUNT}${COUNT}$`, "i",
);

// Rappi parte la fecha en dos renglones: se vuelve a unir.
const SPLIT_ISO_DATE = /^(\d{4}-\d{2})-[ \t]+(.*)\r?\n(\d{2})[ \t]*$/gm;
const CARD_CONTINUATION = /Tarjeta\s+(?:virtual|digital)[^\n]*?\*{2,4}\s*(\d{4})/i;
const EMBEDDED_CARD = /\*{3}\s*(\d{4})/;
const PLATA_LEADING_CARD = /^(\d{4})\s+(.*)$/;
const PLATA_TRAILING_FX = new RegExp(String.raw`\s+${SIGN_SRC}\s*[\d.,]+\s+MXN\s+[\d.]+$`);
const RFC_SUFFIX = /\s*[;|]?\s*RFC:.*$/i;
const INSTALLMENT_HINT = /(^\d{1,2}\s+DE\s+\d{1,2}\b|\bA\s+(?:\d{1,2}\s+)?MESES\b|\s-\s\d{1,2}\/\d{1,2}$|\bMSI\b)/i;
const DIGITAL_CARD_SUFFIX = /\s*;\s*Tarjeta\s+(?:digital|virtual).*$/i;
const INSTALLMENT_SUFFIX = /\s+-\s*\d{1,2}\/\d{1,2}$/;
// Banamex lista cada mensualidad como un cargo más: "MERCADO PAGO 011 de 012" o "(2 de 9)".
const TRAILING_INSTALLMENT = /\s*\(?\b(\d{1,3})\s+de\s+(\d{1,3})\b\)?\s*$/i;
const WRAPPED_HEAD = /^[A-ZÁÉÍÓÚÑ ]{4,40}$/;
const NEGATIVE = new Set(["-", "−", "–", "—"]);
const EPSILON = 0.005;
const MIN_SHARED_WORD = 4;

const cleanDescription = (raw: string) =>
  raw.replace(PLATA_TRAILING_FX, "").replace(RFC_SUFFIX, "").replace(DIGITAL_CARD_SUFFIX, "").replace(INSTALLMENT_SUFFIX, "")
    .replace(TRAILING_INSTALLMENT, "").replace(/^[|\s]+/, "").replace(/^1VA\b/, "IVA").replace(/\s+/g, " ").trim();

const words = (s: string) =>
  new Set(stripAccents(s).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= MIN_SHARED_WORD && !/^\d+$/.test(w)));
const shareWord = (a: string, b: string) => {
  const other = words(b);
  return [...words(a)].some((w) => other.has(w));
};

const markInstallmentCharges = (movements: Movement[], installments: Installment[]): Movement[] =>
  movements.map((m) =>
    !m.isInstallmentCharge && m.amount > 0 && installments.some(
      (i) => (Math.abs(i.requiredPayment - m.amount) < EPSILON || Math.abs(i.originalAmount - m.amount) < EPSILON) &&
        shareWord(i.description, m.description),
    ) ? { ...m, isInstallmentCharge: true } : m,
  );

const cents = (n: number) => Math.round(n * 100) / 100;

export function parseStatement(rawText: string): ParsedStatement | null {
  const text = rawText.replace(SPLIT_ISO_DATE, "$1-$3 $2");
  const summary = parseSummary(text);
  if (!summary) return null;

  let movements: Movement[] = [];
  const installments: Installment[] = [];
  const fromCharges: { movement: Movement; current: number; total: number }[] = [];
  let previous = "";

  for (const rawLine of text.split(/\r?\n/)) {
    // El OCR deja barras verticales (bordes de tabla) pegadas al renglón.
    const line = rawLine.trim().replace(/^\|+|\|+$/g, "").trim();
    if (!line) continue;
    const head = previous;
    previous = line;

    const msi = INTEREST_INSTALLMENT_LINE.exec(line) ?? INSTALLMENT_LINE.exec(line);
    if (msi) {
      const purchaseDate = parseStatementDate(msi[1]);
      const current = Number(msi[6]);
      const total = Number(msi[7]);
      if (purchaseDate && total >= 2 && current >= 0 && current <= total) {
        installments.push({
          purchaseDate, description: cleanDescription(msi[2]), originalAmount: money(msi[3]),
          pendingBalance: money(msi[4]), requiredPayment: money(msi[5]), current, total,
        });
      }
      continue;
    }

    const mv = MOVEMENT_LINE.exec(line);
    if (mv) {
      const operationDate = parseStatementDate(mv[1]);
      if (!operationDate) continue;
      const absolute = money(mv[5]);
      let description = WRAPPED_HEAD.test(head) ? `${head} ${mv[3]}` : mv[3];
      let card: string | null = null;
      const leading = PLATA_LEADING_CARD.exec(description);
      if (leading) [, card, description] = leading;
      card = card ?? EMBEDDED_CARD.exec(description)?.[1] ?? null;
      const negative = NEGATIVE.has(mv[4]);
      // La pista se busca antes de limpiar: la limpieza quita "- 2/6" y "011 de 012".
      const hint = description.replace(RFC_SUFFIX, "").trim();
      const tail = negative ? null : TRAILING_INSTALLMENT.exec(hint);
      const tailCurrent = tail ? Number(tail[1]) : 0;
      const tailTotal = tail ? Number(tail[2]) : 0;
      const isTail = tailTotal >= 2 && tailCurrent >= 1 && tailCurrent <= tailTotal;
      const movement: Movement = {
        operationDate, chargeDate: parseStatementDate(mv[2]), description: cleanDescription(description),
        amount: negative ? -absolute : absolute, cardLast4: card,
        isInstallmentCharge: !negative && (INSTALLMENT_HINT.test(hint) || isTail),
      };
      movements.push(movement);
      if (isTail) fromCharges.push({ movement, current: tailCurrent, total: tailTotal });
      continue;
    }

    const continuation = CARD_CONTINUATION.exec(line);
    const last = movements[movements.length - 1];
    if (continuation && last && last.cardLast4 === null) movements = [...movements.slice(0, -1), { ...last, cardLast4: continuation[1] }];
  }

  // Sin tabla de compras a meses (Banamex) la compra se reconstruye: original = mensualidad × meses.
  const inferred = fromCharges
    .filter(({ movement }) => !installments.some(
      (i) => Math.abs(i.requiredPayment - movement.amount) < EPSILON && shareWord(i.description, movement.description),
    ))
    .map(({ movement, current, total }) => ({
      purchaseDate: movement.operationDate, description: movement.description, originalAmount: cents(movement.amount * total),
      pendingBalance: cents(movement.amount * (total - current)), requiredPayment: movement.amount, current, total,
    }));
  const all = [...installments, ...inferred];
  return { summary, movements: markInstallmentCharges(movements, all), installments: all };
}

// ---------------------------------------------------------------- conciliación

/** Lo que se necesita de un gasto de la app para compararlo. */
export interface StatementTx {
  id: string;
  card_id: string | null;
  merchant: string;
  amount: number;
  occurred_at: string;
  payment_mode: "contado" | "msi";
}

const ALIASES: [RegExp, string][] = [[/merpago/g, "mercadopago"], [/mpago/g, "mercadopago"]];

const merchantKey = (raw: string) =>
  ALIASES.reduce((key, [short, long]) => key.replace(short, long), stripAccents(raw).toLowerCase().replace(/[^a-z0-9]/g, ""));

const bigrams = (s: string) => {
  const out = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) out.set(s.slice(i, i + 2), (out.get(s.slice(i, i + 2)) ?? 0) + 1);
  return out;
};

/** Similitud 0..1 (Dice sobre bigramas) entre dos nombres de comercio. */
export function merchantSimilarity(a: string, b: string): number {
  const ka = merchantKey(a);
  const kb = merchantKey(b);
  if (!ka || !kb) return 0;
  if (ka === kb) return 1;
  if (ka.length < 2 || kb.length < 2) return 0;
  const other = bigrams(kb);
  let shared = 0;
  for (const [gram, count] of bigrams(ka)) shared += Math.min(count, other.get(gram) ?? 0);
  return (2 * shared) / (ka.length - 1 + kb.length - 1);
}

const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const daysBetween = (a: string, b: string) => Math.abs(dayNumber(a) - dayNumber(b));
export const addDays = (iso: string, days: number) => new Date((dayNumber(iso) + days) * 86_400_000).toISOString().slice(0, 10);

const PAYMENT_HINT = /pago|spei|transferencia|dep[oó]sito/i;
// Abonos que no son un pago hecho a la tarjeta: devoluciones, bonificaciones y "Abono de <compra a meses>".
const NOT_A_PAYMENT = /devoluci|reembolso|bonificaci|cancelaci|ajuste|abono de/i;

export const isCardPayment = (m: Movement) => m.amount < 0 && PAYMENT_HINT.test(m.description) && !NOT_A_PAYMENT.test(m.description);

/** Corte que liquidan los abonos de este estado: el anterior al suyo. */
export function previousCutoff(summary: StatementSummary): string {
  if (summary.periodStart) return addDays(summary.periodStart, -1);
  const [y, m, d] = summary.cutoffDate.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 2, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** Cada pago ya capturado se empareja con a lo más un abono del mismo monto, para no duplicarlo. */
export function detectCardPayments(movements: Movement[], existing: { amount: number }[]) {
  const unused = existing.map((p) => Math.round(Math.abs(p.amount) * 100));
  return movements
    .filter(isCardPayment)
    .sort((a, b) => a.operationDate.localeCompare(b.operationDate))
    .map((movement) => {
      const i = unused.indexOf(Math.round(Math.abs(movement.amount) * 100));
      if (i >= 0) unused.splice(i, 1);
      return { movement, amount: Math.abs(movement.amount), alreadyRegistered: i >= 0 };
    });
}

const REFUND_SLACK_DAYS = 2;
const REFUND_MIN_SIMILARITY = 0.5;

function pairRefunds(refunds: Movement[], charges: Movement[]) {
  let left = [...charges];
  const pairs: { charge: Movement; refund: Movement }[] = [];
  const orphans: Movement[] = [];
  for (const refund of [...refunds].sort((a, b) => a.operationDate.localeCompare(b.operationDate))) {
    const [charge] = left
      .filter((c) => Math.abs(c.amount + refund.amount) < EPSILON && c.operationDate <= addDays(refund.operationDate, REFUND_SLACK_DAYS) &&
        merchantSimilarity(c.description, refund.description) >= REFUND_MIN_SIMILARITY)
      .sort((a, b) => merchantSimilarity(b.description, refund.description) - merchantSimilarity(a.description, refund.description) ||
        daysBetween(a.operationDate, refund.operationDate) - daysBetween(b.operationDate, refund.operationDate));
    if (charge) {
      pairs.push({ charge, refund });
      left = left.filter((c) => c !== charge);
    } else orphans.push(refund);
  }
  return { pairs, orphans, left };
}

function bestMatch<T extends StatementTx>(pool: T[], m: Movement, tolerance: number): T | undefined {
  return pool
    .filter((t) => Math.abs(t.amount - m.amount) < EPSILON && daysBetween(t.occurred_at, m.operationDate) <= tolerance)
    .sort((a, b) => merchantSimilarity(b.merchant, m.description) - merchantSimilarity(a.merchant, m.description) ||
      daysBetween(a.occurred_at, m.operationDate) - daysBetween(b.occurred_at, m.operationDate))[0];
}

export function reconcile<T extends StatementTx>(statement: ParsedStatement, transactions: T[], cardId: string, tolerance = 5) {
  const from = statement.summary.periodStart;
  const to = statement.summary.periodEnd ?? statement.summary.cutoffDate;
  const mine = transactions.filter((t) => t.card_id === cardId);
  const { pairs, orphans, left } = pairRefunds(
    statement.movements.filter((m) => m.amount < 0 && !isCardPayment(m)),
    statement.movements.filter((m) => m.amount > 0 && !m.isInstallmentCharge),
  );

  let pool = mine.filter((t) => t.payment_mode === "contado" &&
    (!from || t.occurred_at >= addDays(from, -tolerance)) && t.occurred_at <= addDays(to, tolerance));
  const take = (m: Movement) => {
    const found = bestMatch(pool, m, tolerance);
    if (found) pool = pool.filter((t) => t !== found);
    return found;
  };
  const refundedInApp = pairs.map((p) => take(p.charge)).filter((t): t is T => Boolean(t));

  const matched: { movement: Movement; transaction: T }[] = [];
  const missingInApp: Movement[] = [];
  for (const movement of [...left].sort((a, b) => a.operationDate.localeCompare(b.operationDate))) {
    const found = take(movement);
    if (found) matched.push({ movement, transaction: found });
    else missingInApp.push(movement);
  }

  // Compras a meses: por monto original; el nombre desempata.
  let msiPool = mine.filter((t) => t.payment_mode === "msi");
  const matchedInstallments: Installment[] = [];
  const missingInstallments: Installment[] = [];
  for (const installment of statement.installments) {
    const [found] = msiPool
      // Un centavo por mensualidad de holgura: el original reconstruido puede diferir del real.
      .filter((t) => Math.abs(t.amount - installment.originalAmount) < Math.max(EPSILON, 0.01 * installment.total))
      .sort((a, b) => merchantSimilarity(b.merchant, installment.description) - merchantSimilarity(a.merchant, installment.description));
    if (found) {
      matchedInstallments.push(installment);
      msiPool = msiPool.filter((t) => t !== found);
    } else missingInstallments.push(installment);
  }

  return {
    matched,
    missingInApp,
    notInStatement: pool.filter((t) => (!from || t.occurred_at >= from) && t.occurred_at <= to),
    matchedInstallments,
    missingInstallments,
    refunded: pairs,
    refundedInApp,
    refundsWithoutCharge: orphans,
  };
}
