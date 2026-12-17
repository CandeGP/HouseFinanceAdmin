import { test } from "node:test";
import assert from "node:assert/strict";
import { detectRecurring } from "./recurring.ts";

const tx = (merchant: string, amount: number, occurred_at: string) => ({ merchant, amount, occurred_at, status: "confirmed", payment_mode: "contado" });

test("tres meses con monto parecido es un cargo recurrente; dos meses o montos dispares no", () => {
  const found = detectRecurring([
    tx("Música 123", 115, "2026-10-05"), tx("Musica 456", 115, "2026-11-05"), tx("MUSICA", 129, "2026-12-05"),
    tx("Gimnasio", 500, "2026-11-01"), tx("Gimnasio", 500, "2026-12-01"),
    tx("Súper", 100, "2026-10-02"), tx("Súper", 900, "2026-11-09"), tx("Súper", 400, "2026-12-03"),
  ], "2026-12-16");
  assert.deepEqual(found, [{ merchant: "MUSICA", amount: 115, nextExpected: "2027-01-05", lastDate: "2026-12-05", cardId: null, categoryId: null }]);
});
