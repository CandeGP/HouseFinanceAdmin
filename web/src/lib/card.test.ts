import { test } from "node:test";
import assert from "node:assert/strict";
import { daysUntilCut, inkFor, paidInstant, splitPayment, validateCard, type CardDraft } from "./card.ts";

const draft: CardDraft = {
  kind: "credit", brand: "visa", name: " Azul ", bank: "BBVA", last4: "1234", limitText: "$30,000",
  cutoffText: "5", dueText: "25", budgetText: "", color: null, hasCashback: false,
};

test("la tarjeta de crédito pide límite, corte y pago; la de débito no", () => {
  const ok = validateCard(draft);
  assert.ok(ok.ok);
  assert.equal(ok.value.name, "Azul");
  assert.equal(ok.value.credit_limit, 30000);
  assert.equal(ok.value.monthly_budget, null);

  const bad = validateCard({ ...draft, last4: "12", limitText: "", cutoffText: "0", dueText: "32", budgetText: "x" });
  assert.ok(!bad.ok);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["budget", "cutoff", "due", "last4", "limit"]);

  const debit = validateCard({ ...draft, kind: "debit", limitText: "", cutoffText: "", dueText: "" });
  assert.ok(debit.ok);
  assert.equal(debit.value.credit_limit, 0);
});

test("el pago cubre primero el corte y lo que sobra va a donde se elija", () => {
  assert.deepEqual(splitPayment(500, 1000, "capital"), [{ amount: 500, destination: "cycle" }]);
  assert.deepEqual(splitPayment(1500.1, 1000, "next_cycle"), [
    { amount: 1000, destination: "cycle" }, { amount: 500.1, destination: "next_cycle" },
  ]);
  assert.deepEqual(splitPayment(200, 0, "capital"), [{ amount: 200, destination: "capital" }]);
});

test("el pago de otro día queda al mediodía y al editar se conserva la hora", () => {
  const now = new Date(2026, 11, 16, 9, 15);
  assert.equal(paidInstant("2026-12-16", "2026-12-16", now), now.toISOString());
  assert.equal(paidInstant("2026-12-10", "2026-12-16", now), new Date(2026, 11, 10, 12).toISOString());
  const original = new Date(2026, 11, 10, 18, 30).toISOString();
  assert.equal(paidInstant("2026-12-10", "2026-12-16", now, original), original);
});

test("días al corte: hoy, este mes, el siguiente, cambio de año y mes corto", () => {
  assert.equal(daysUntilCut("2026-12-16", 16), 0);
  assert.equal(daysUntilCut("2026-12-16", 20), 4);
  assert.equal(daysUntilCut("2026-12-16", 5), 20);
  assert.equal(daysUntilCut("2026-12-30", 5), 6);
  assert.equal(daysUntilCut("2027-02-10", 31), 18);
});

test("texto oscuro sobre amarillo y blanco sobre azul", () => {
  assert.equal(inkFor("#F59E0B"), "#1A1442");
  assert.equal(inkFor("#375390"), "#FFFFFF");
});
