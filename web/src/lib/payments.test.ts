import { test } from "node:test";
import assert from "node:assert/strict";
import { distinctPayees, evidencePath, validatePayment, type PaymentDraft } from "./payments.ts";

const draft: PaymentDraft = {
  method: "cash", amountText: "350", date: "2026-12-16", time: "14:30", concept: " Renta ",
  counterparty: " ", reference: "", categoryId: null, notes: "",
};

test("el pago válido sale limpio y con la hora local", () => {
  const result = validatePayment(draft);
  assert.ok(result.ok);
  assert.equal(result.value.concept, "Renta");
  assert.equal(result.value.counterparty, null);
  assert.equal(result.value.paid_at, new Date(2026, 11, 16, 14, 30).toISOString());
});

test("concepto, monto y hora son obligatorios", () => {
  const result = validatePayment({ ...draft, concept: "", amountText: "0", time: "" });
  assert.ok(!result.ok);
  assert.deepEqual(Object.keys(result.errors).sort(), ["amount", "concept", "time"]);
});

test("el comprobante va en la carpeta propia y solo con tipos admitidos", () => {
  assert.equal(evidencePath("h", "u", "f", "application/pdf"), "h/u/f.pdf");
  assert.equal(evidencePath("h", "u", "f", "image/heic"), null);
  assert.deepEqual(distinctPayees(["Ana", null, "ana", " Beto "]), ["Ana", "Beto"]);
});
