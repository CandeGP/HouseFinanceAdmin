import { test } from "node:test";
import assert from "node:assert/strict";
import { monthSummary } from "./monthSummary.ts";

test("suma solo lo confirmado, cuenta lo pendiente y ordena categorías de mayor a menor", () => {
  const summary = monthSummary({
    title: "diciembre 2026",
    money: (n) => `$${n}`,
    categories: [{ id: "a", name: "Súper" }, { id: "b", name: "Comida" }],
    items: [
      { amount: 300, status: "confirmed", category_id: "a" },
      { amount: 100, status: "confirmed", category_id: "b" },
      { amount: 999, status: "pending_review", category_id: "b" },
    ],
  });
  assert.equal(summary.total, "$400");
  assert.equal(summary.count, 2);
  assert.equal(summary.pendingReview, 1);
  assert.deepEqual(summary.top.map((t) => [t.label, t.pct]), [["Súper", 75], ["Comida", 25]]);
});
