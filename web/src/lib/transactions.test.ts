import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dayTotals, filterAndSort, parseAmount, spendingByCategory, suggestForMerchant, suggestedCategoryIds,
  validateDraft, type Draft,
} from "./transactions.ts";

const tx = (id: string, amount: number, card_id: string | null, occurred_at: string, status = "confirmed") =>
  ({ id, amount, card_id, occurred_at, status, category_id: null as string | null });

const items = [
  tx("a", 100, "c1", "2026-10-01"), tx("b", 300, "c2", "2026-10-05"),
  tx("c", 200, "c1", "2026-10-09"), tx("d", 200, "c1", "2026-10-03"),
];
const ids = (card: string | null, sort: "date" | "highest" | "lowest") => filterAndSort(items, card, sort).map((t) => t.id);

test("ordena y filtra igual que Android", () => {
  assert.deepEqual(ids(null, "date"), ["c", "b", "d", "a"]);
  assert.deepEqual(ids(null, "highest"), ["b", "c", "d", "a"]);
  assert.deepEqual(ids(null, "lowest"), ["a", "c", "d", "b"]);
  assert.deepEqual(ids("c1", "date"), ["c", "d", "a"]);
});

test("los totales por día y por categoría solo cuentan lo confirmado", () => {
  const list = [tx("x", 100, "c1", "2026-11-04"), tx("y", 50, "c2", "2026-11-04"), tx("z", 999, null, "2026-11-04", "pending_review")];
  assert.deepEqual(dayTotals(list), { "2026-11-04": 150 });
  assert.deepEqual(spendingByCategory(list, []), [{ label: "Sin categoría", total: 150, pct: 100 }]);
});

test("el monto acepta formatos de dinero y la coma decimal del teclado", () => {
  assert.equal(parseAmount("$1,234.50"), 1234.5);
  assert.equal(parseAmount(" 99 "), 99);
  assert.equal(parseAmount("12,50"), 12.5);
  assert.equal(parseAmount("1,250"), 1250);
  assert.equal(parseAmount("1.005"), 1.01);
  for (const bad of ["", "0", "-5", "abc", "1.2.3"]) assert.equal(parseAmount(bad), null);
});

const draft: Draft = {
  merchant: " Súper ", amountText: "100", date: "2026-12-16", cardId: "c1", categoryId: null,
  mode: "contado", installmentsText: "", installmentNumberText: "", notes: "  ",
};

test("el borrador válido sale limpio y el vacío marca sus errores", () => {
  const ok = validateDraft(draft);
  assert.ok(ok.ok);
  assert.equal(ok.value.merchant, "Súper");
  assert.equal(ok.value.notes, null);
  assert.equal(ok.value.installments, null);

  const bad = validateDraft({ ...draft, merchant: "", amountText: "x", cardId: null, date: "" });
  assert.ok(!bad.ok);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["amount", "card", "date", "merchant"]);
});

test("a meses pide 2 o más mensualidades y la actual entre 0 y el total", () => {
  const msi: Draft = { ...draft, mode: "msi", installmentsText: "12" };
  const first = validateDraft(msi);
  assert.ok(first.ok);
  assert.equal(first.value.installment_number, 1);
  assert.ok(validateDraft({ ...msi, installmentNumberText: "0" }).ok);
  assert.ok(!validateDraft({ ...msi, installmentNumberText: "13" }).ok);
  assert.ok(!validateDraft({ ...msi, installmentsText: "1" }).ok);
});

test("sugiere por comercio y por lo más usado", () => {
  const history = [{ merchant: "MERPAGO Tienda", category_id: "a" }, { merchant: "Otra", category_id: "b" }];
  assert.equal(suggestForMerchant("mercado pago tienda", history)?.category_id, "a");
  assert.equal(suggestForMerchant("me", history), undefined);
  const categories = [{ id: "x", icon: null }, { id: "super", icon: "cart" }, { id: "gas", icon: "fuel" }, { id: "y", icon: null }];
  assert.deepEqual(suggestedCategoryIds(["y", "y", null], categories), ["y", "super", "gas"]);
});
