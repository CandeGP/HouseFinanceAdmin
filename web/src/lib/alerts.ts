// Avisos dentro de la app, con las mismas reglas que Android (CycleAlerts, BudgetAlerts y LoanReminders):
// corte y pago a 3, 1 y 0 días, presupuesto superado y préstamos abiertos cada 15 días.
import { cardLabel, type CardIdentity } from "./cards.ts";
import type { Estimate, MonthSpend, PayStatus } from "./data.ts";
import type { LoanView } from "./loans.ts";
import { daysBetween, paymentObligations } from "./plan.ts";

export const ALERT_LEAD_DAYS = 3;
export const LOAN_REMINDER_DAYS = 15;

export interface Alert {
  key: string;
  kind: "cutoff" | "due" | "budget" | "loan";
  title: string;
  text: string;
  /** Ordena: lo que vence antes va primero. */
  daysLeft: number;
}

export interface AlertInput {
  cards: CardIdentity[];
  estimates: Record<string, Estimate | undefined>;
  payStatus: Record<string, PayStatus | undefined>;
  monthSpend: Record<string, MonthSpend | undefined>;
  loans: LoanView[];
  today: string;
  money: (n: number) => string;
  dayLabel: (iso: string) => string;
}

const when = (days: number) => (days === 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días`);

export function buildAlerts({ cards, estimates, payStatus, monthSpend, loans, today, money, dayLabel }: AlertInput): Alert[] {
  const out: Alert[] = [];
  for (const card of cards) {
    const label = cardLabel(card);
    const estimate = estimates[card.id];
    const cut = estimate ? daysBetween(today, estimate.cycle_end) : -1;
    if (estimate && cut >= 0 && cut <= ALERT_LEAD_DAYS) {
      out.push({
        key: `${card.id}:cutoff:${estimate.cycle_end}`, kind: "cutoff", daysLeft: cut,
        title: `Corte de ${label} ${when(cut)}`,
        text: `Lo que gastes después del ${dayLabel(estimate.cycle_end)} entra al siguiente ciclo.`,
      });
    }
    for (const due of paymentObligations(estimate, payStatus[card.id], today)) {
      if (due.daysUntilDue < 0 || due.daysUntilDue > ALERT_LEAD_DAYS) continue;
      out.push({
        key: `${card.id}:due:${due.dueDate}`, kind: "due", daysLeft: due.daysUntilDue,
        title: `Pago de ${label} vence ${when(due.daysUntilDue)}`,
        text: `Pago estimado ${money(due.amount)} · fecha límite ${dayLabel(due.dueDate)}.`,
      });
    }
    const spend = monthSpend[card.id];
    if (spend?.budget && spend.spent > spend.budget) {
      out.push({
        key: `${card.id}:budget:${today.slice(0, 7)}`, kind: "budget", daysLeft: 0,
        title: `Superaste el presupuesto de ${label}`,
        text: `Llevas ${money(spend.spent)} de ${money(spend.budget)} este mes (${Math.round((spend.spent / spend.budget) * 100)}%), ${money(spend.spent - spend.budget)} de más.`,
      });
    }
  }
  for (const view of loans) {
    const days = daysBetween(view.loan.occurred_on, today);
    if (view.state !== "open" || days < LOAN_REMINDER_DAYS) continue;
    const lent = view.loan.direction === "lent";
    out.push({
      key: `loan:${view.loan.id}:${Math.floor(days / LOAN_REMINDER_DAYS) * LOAN_REMINDER_DAYS}`, kind: "loan", daysLeft: 0,
      title: lent ? `${view.loan.person} te debe ${money(view.remaining)}` : `Le debes ${money(view.remaining)} a ${view.loan.person}`,
      text: `Hace ${days} días que ${lent ? "se lo prestaste" : "te lo prestó"}. Registra el abono en Préstamos cuando se salde.`,
    });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft || a.title.localeCompare(b.title));
}
