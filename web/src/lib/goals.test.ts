import { test } from "node:test";
import assert from "node:assert/strict";
import { quincenasLeft, setAside, validateGoal } from "./goals.ts";

test("cuenta los cierres de quincena hasta la fecha, incluso al cruzar el año", () => {
  assert.equal(quincenasLeft("2026-12-17", "2026-12-31"), 1); // solo el fin de mes
  assert.equal(quincenasLeft("2026-12-17", "2027-01-15"), 2);
  assert.equal(quincenasLeft("2026-12-17", "2027-02-28"), 5);
  assert.equal(quincenasLeft("2026-12-17", "2026-12-17"), 0);
});

test("reparte lo que falta entre las quincenas que quedan; vencida pide todo ya", () => {
  const plan = setAside({ target_amount: 15000, saved_amount: 3000, due_on: "2027-02-28" }, "2026-12-17");
  assert.deepEqual([plan.remaining, plan.quincenas, plan.perQuincena, plan.perMonth], [12000, 5, 2400, 4800]);
  const late = setAside({ target_amount: 1000, saved_amount: 400, due_on: "2026-12-01" }, "2026-12-17");
  assert.equal(late.overdue, true);
  assert.equal(late.perQuincena, 600);
  assert.equal(setAside({ target_amount: 100, saved_amount: 100, due_on: "2027-01-01" }, "2026-12-17").done, true);
});

test("valida nombre, monto y fecha futura", () => {
  const parse = (t: string) => (Number(t) > 0 ? Number(t) : null);
  assert.equal(validateGoal(" ", "100", "2027-01-01", "2026-12-17", parse).ok, false);
  assert.equal(validateGoal("Viaje", "0", "2027-01-01", "2026-12-17", parse).ok, false);
  assert.equal(validateGoal("Viaje", "100", "2026-12-17", "2026-12-17", parse).ok, false);
  assert.equal(validateGoal(" Viaje ", "100", "2027-01-01", "2026-12-17", parse).ok, true);
});
