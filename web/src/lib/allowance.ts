// «Cuánto me puedo gastar hoy»: lo que queda del ingreso del mes entre los días que faltan.
export interface Allowance {
  /** Ingreso menos lo ya gastado y lo comprometido en cargos recurrentes; puede ser negativo. */
  margin: number;
  /** Por día, contando hoy; nunca negativo. */
  perDay: number;
  daysLeft: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** shortcut: todo lo gastado cuenta el día que se hizo (también compras a meses), no por mensualidad; afinar si hace ruido. */
export function dailyAllowance(income: number, spent: number, committed: number, today: string): Allowance {
  const [y, m, d] = today.split("-").map(Number);
  const daysLeft = new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1;
  const margin = round2(income - spent - committed);
  return { margin, perDay: margin > 0 ? round2(margin / daysLeft) : 0, daysLeft };
}
