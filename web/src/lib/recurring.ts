// Cargos que se repiten cada mes (suscripciones, servicios, renta), igual que Recurring en Android.
export interface RecurringTx {
  merchant: string;
  amount: number;
  occurred_at: string;
  status: string;
  payment_mode: string;
}

export interface RecurringCharge { merchant: string; amount: number; nextExpected: string }

const LOOKBACK_MONTHS = 6;
const MIN_MONTHS = 3;
const ACTIVE_DAYS = 45;
const TOLERANCE = 0.2;
const MIN_SHARE_IN_RANGE = 0.8;
const MAX_PER_MONTH = 1.5;
const GRACE_DAYS = 10;
const HORIZON_DAYS = 31;

const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/** Mismo día del mes, recortado al último día si no existe. */
function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

const key = (merchant: string) => merchant.normalize("NFD").replace(/\p{Mn}+/gu, "").toLowerCase().replace(/[^a-z]/g, "");

export function detectRecurring(txs: RecurringTx[], today: string): RecurringCharge[] {
  const since = addMonths(today, -LOOKBACK_MONTHS);
  const groups = new Map<string, RecurringTx[]>();
  for (const t of txs) {
    const day = t.occurred_at.slice(0, 10);
    const name = key(t.merchant);
    if (!name || t.status !== "confirmed" || t.payment_mode !== "contado" || day <= since || day > today) continue;
    groups.set(name, [...(groups.get(name) ?? []), { ...t, occurred_at: day }]);
  }
  return [...groups.values()]
    .flatMap((group) => {
      const months = new Set(group.map((t) => t.occurred_at.slice(0, 7))).size;
      if (months < MIN_MONTHS || group.length > months * MAX_PER_MONTH) return [];
      const amounts = group.map((t) => t.amount).sort((a, b) => a - b);
      const mid = Math.floor(amounts.length / 2);
      const typical = amounts.length % 2 ? amounts[mid] : (amounts[mid - 1] + amounts[mid]) / 2;
      if (group.filter((t) => Math.abs(t.amount - typical) <= typical * TOLERANCE).length < group.length * MIN_SHARE_IN_RANGE) return [];
      const last = group.reduce((a, b) => (b.occurred_at > a.occurred_at ? b : a));
      if (dayNumber(today) - dayNumber(last.occurred_at) > ACTIVE_DAYS) return [];
      const next = addMonths(last.occurred_at, 1);
      const away = dayNumber(next) - dayNumber(today);
      return away < -GRACE_DAYS || away > HORIZON_DAYS ? [] : [{ merchant: last.merchant.trim(), amount: typical, nextExpected: next }];
    })
    .sort((a, b) => a.nextExpected.localeCompare(b.nextExpected));
}
