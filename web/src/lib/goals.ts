// Metas de ahorro: cuánto falta y cuánto apartar. Las quincenas terminan el día 15 y el último día del mes,
// igual que en el Resumen.

export interface Goal {
  id: string;
  owner_id: string;
  name: string;
  target_amount: number;
  saved_amount: number;
  due_on: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Cierres de quincena que hay después de [today] y hasta [due] (ambos "YYYY-MM-DD"). */
export function quincenasLeft(today: string, due: string): number {
  if (due <= today) return 0;
  const [ty, tm] = today.split("-").map(Number);
  const [dy, dm] = due.split("-").map(Number);
  let count = 0;
  for (let y = ty, m = tm; y < dy || (y === dy && m <= dm); m === 12 ? (y += 1, m = 1) : (m += 1)) {
    for (const day of [15, lastDay(y, m)]) {
      const end = `${y}-${pad(m)}-${pad(day)}`;
      if (end > today && end <= due) count += 1;
    }
  }
  return count;
}

export interface SetAside {
  remaining: number;
  done: boolean;
  overdue: boolean;
  quincenas: number;
  perQuincena: number;
  perMonth: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** Lo que falta y cuánto apartar por quincena (y por mes) para llegar a la fecha. */
export function setAside(goal: Pick<Goal, "target_amount" | "saved_amount" | "due_on">, today: string): SetAside {
  const remaining = cents(Math.max(0, goal.target_amount - goal.saved_amount));
  const quincenas = quincenasLeft(today, goal.due_on);
  const done = remaining === 0;
  // Vencida y sin cumplir: todo lo que falta cuenta como urgente en la siguiente quincena.
  const perQuincena = done ? 0 : cents(remaining / Math.max(1, quincenas));
  return { remaining, done, overdue: !done && goal.due_on <= today, quincenas, perQuincena, perMonth: cents(perQuincena * 2) };
}

export type GoalCheck = { ok: true; value: { name: string; target_amount: number; due_on: string } } | { ok: false; error: string };

export function validateGoal(name: string, targetText: string, due: string, today: string, parse: (t: string) => number | null): GoalCheck {
  const clean = name.trim();
  const target = parse(targetText);
  if (!clean || clean.length > 60) return { ok: false, error: "Ponle un nombre de hasta 60 letras." };
  if (target === null || target <= 0) return { ok: false, error: "Escribe cuánto quieres juntar." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || due <= today) return { ok: false, error: "Elige una fecha futura." };
  return { ok: true, value: { name: clean, target_amount: target, due_on: due } };
}
