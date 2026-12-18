import assert from "node:assert/strict";
import { test } from "node:test";
import { isSelectable, isoOf, monthGrid, shiftYearMonth } from "./calendar.ts";

test("dic 2026 empieza en martes (domingo primero) y tiene 5 semanas", () => {
  const grid = monthGrid(2026, 12);
  assert.equal(grid.length, 5);
  assert.deepEqual(grid[0], [null, null, 1, 2, 3, 4, 5]);
  assert.deepEqual(grid[4].slice(0, 5), [27, 28, 29, 30, 31]);
  assert.equal(grid.flat().filter((d) => d !== null).length, 31);
});

test("febrero bisiesto tiene 29 días y todas las semanas miden 7", () => {
  const grid = monthGrid(2028, 2);
  assert.equal(grid.flat().filter((d) => d !== null).length, 29);
  assert.ok(grid.every((week) => week.length === 7));
});

test("min y max son inclusivos y los dos son opcionales", () => {
  assert.ok(isSelectable("2026-12-17", undefined, "2026-12-17"));
  assert.ok(!isSelectable("2026-12-18", undefined, "2026-12-17"));
  assert.ok(!isSelectable("2026-12-17", "2026-12-18"));
  assert.ok(isSelectable("2026-12-17"));
});

test("cambia de mes cruzando el año y arma la fecha con ceros", () => {
  assert.deepEqual(shiftYearMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftYearMonth(2027, 1, -1), { year: 2026, month: 12 });
  assert.equal(isoOf(2026, 3, 5), "2026-03-05");
});
