import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetLevel, changeLabel, monthToDateRanges, sortBudgetRows, trendRows } from "./reports.ts";

test("el presupuesto avisa desde el 80% y se pasa solo por encima del 100%", () => {
  assert.equal(budgetLevel(79.99, 100), "ok");
  assert.equal(budgetLevel(80, 100), "near");
  assert.equal(budgetLevel(100, 100), "near");
  assert.equal(budgetLevel(100.01, 100), "over");
  assert.equal(budgetLevel(5, null), "none");
});

test("primero las categorías con presupuesto, por avance; luego por gasto", () => {
  const rows = [
    { name: "sin", spent: 900, budget: null }, { name: "baja", spent: 10, budget: 100 },
    { name: "alta", spent: 90, budget: 100 },
  ];
  assert.deepEqual(sortBudgetRows(rows).map((r) => r.name), ["alta", "baja", "sin"]);
});

test("compara por nombre y etiqueta el cambio", () => {
  const rows = trendRows([{ label: "Súper", total: 112 }, { label: "Nuevo", total: 5 }], [{ label: "Súper", total: 100 }]);
  assert.deepEqual(rows.map((r) => [r.label, changeLabel(r)]), [["Súper", "+12%"], ["Nuevo", "nuevo"]]);
  assert.equal(changeLabel({ label: "x", current: 10, previous: 10 }), null);
});

test("el tramo del mes anterior se recorta si el día no existe y cruza de año", () => {
  assert.deepEqual(monthToDateRanges("2026-03-31").previous, { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(monthToDateRanges("2027-01-15"), {
    current: { from: "2027-01-01", to: "2027-01-15" },
    previous: { from: "2026-12-01", to: "2026-12-15" },
  });
});
