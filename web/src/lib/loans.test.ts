import { test } from "node:test";
import assert from "node:assert/strict";
import { findDuplicates, friends, loanTotals, loanViews, settlementPlan, validateRepayment, validateSplit, type Loan } from "./loans.ts";

const loan = (id: string, person: string, direction: Loan["direction"], amount: number, extra: Partial<Loan> = {}): Loan => ({
  id, owner_id: "u1", person, direction, amount, occurred_on: "2026-12-01", method: "cash", note: null, forgiven_at: null, ...extra,
});

test("el saldo por persona resta abonos y lo que tú debes; lo perdonado no cuenta", () => {
  const views = loanViews(
    [loan("a", "Ana", "lent", 300), loan("b", " ana ", "borrowed", 50), loan("c", "Beto", "lent", 100, { forgiven_at: "2026-12-02" })],
    [{ id: "r", owner_id: "u1", loan_id: "a", amount: 100.1, paid_on: "2026-12-05", method: "cash", note: null }],
  );
  const [ana, beto] = friends(views, ["Ána"]);
  assert.equal(ana.net, 149.9);
  assert.equal(ana.lastActivity, "2026-12-05");
  assert.equal(ana.isPartner, true);
  assert.equal(beto.net, 0);
  assert.deepEqual(loanTotals(views), { owedToYou: 199.9, youOwe: 50 });
  assert.deepEqual(settlementPlan(ana, "u1").map((v) => v.remaining), [199.9, 50]);
  assert.deepEqual(settlementPlan(ana, "u2"), []);
});

test("un abono no pasa de lo que falta y el cobro se divide a la mitad", () => {
  assert.equal(validateRepayment("200", 199.9, "2026-12-16", "2026-12-16", (n) => `$${n}`).ok, false);
  assert.equal(validateRepayment("199.90", 199.9, "2026-12-16", "2026-12-16", String).ok, true);
  const half = validateSplit("Cena", "100.01", "");
  assert.ok(half.ok);
  assert.equal(half.share, 50.01);
  assert.equal(validateSplit("Cena", "100", "101").ok, false);
});

test("duplicado solo si cambia la fuente o el modo, en la misma tarjeta y fechas cercanas", () => {
  const tx = { card_id: "c", merchant: "Tienda Uno", amount: 10, occurred_at: "2026-12-01", status: "confirmed", source: "manual", payment_mode: "contado" };
  const pairs = findDuplicates([
    { ...tx, id: "1" }, { ...tx, id: "2", source: "statement", occurred_at: "2026-12-03" },
    { ...tx, id: "3", card_id: "x", source: "statement" }, { ...tx, id: "4", source: "statement", occurred_at: "2026-12-20" },
  ]);
  assert.deepEqual(pairs.map(([a, b]) => [a.id, b.id]), [["1", "2"]]);
});
