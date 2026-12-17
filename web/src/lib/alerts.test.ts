import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAlerts } from "./alerts.ts";
import type { Estimate } from "./data.ts";
import { loanViews } from "./loans.ts";

const card = { id: "c1", bank: "BBVA", name: "Azul", last4: "1234", color: null };
const estimate = (cycle_end: string, due_date: string): Estimate => ({
  cycle_start: "2026-11-01", cycle_end, due_date, cycle_contado_total: 500, cycle_msi_total: 0, cycle_total: 500,
  msi_remaining: 0, credit_limit: 20000, usage_pct: 2,
});
const base = { cards: [card], payStatus: {}, monthSpend: {}, loans: [], today: "2026-12-17", money: (n: number) => `$${n}`, dayLabel: (d: string) => d };

test("avisa el corte a 3 días y el pago a 1 día, y calla lo lejano", () => {
  const near = buildAlerts({ ...base, estimates: { c1: estimate("2026-12-20", "2026-12-18") } });
  assert.deepEqual(near.map((a) => a.kind), ["due", "cutoff"]);
  assert.equal(buildAlerts({ ...base, estimates: { c1: estimate("2026-12-25", "2027-01-14") } }).length, 0);
});

test("presupuesto: solo si se supera; préstamos: abiertos de 15 días o más", () => {
  const spend = (spent: number) => ({ c1: { spent, budget: 1000, pct: 0 } });
  assert.equal(buildAlerts({ ...base, estimates: {}, monthSpend: spend(1000) }).length, 0);
  assert.equal(buildAlerts({ ...base, estimates: {}, monthSpend: spend(1200) })[0].kind, "budget");

  const loan = (occurred_on: string) => ({ id: "l", owner_id: "u", person: "Hermana", direction: "lent" as const, amount: 300, occurred_on, method: "cash" as const, note: null, forgiven_at: null });
  assert.equal(buildAlerts({ ...base, estimates: {}, loans: loanViews([loan("2026-12-03")], []) }).length, 0);
  assert.equal(buildAlerts({ ...base, estimates: {}, loans: loanViews([loan("2026-12-02")], []) })[0].title, "Hermana te debe $300");
});
