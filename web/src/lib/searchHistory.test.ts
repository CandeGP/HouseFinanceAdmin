import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_IDEAS, HISTORY_MAX, pushHistory, removeHistory, suggestions } from "./searchHistory.ts";

test("la búsqueda nueva va primero y repetirla no la duplica", () => {
  assert.deepEqual(pushHistory(["uber", "café"], "Uber"), ["Uber", "café"]);
  assert.deepEqual(pushHistory([], "  súper  "), ["súper"]);
  assert.deepEqual(pushHistory(["a"], "   "), ["a"]);
});

test("el historial guarda como máximo cuatro búsquedas", () => {
  assert.equal(HISTORY_MAX, 4);
  assert.deepEqual(pushHistory(["d", "c", "b", "a"], "e"), ["e", "d", "c", "b"]);
});

test("borrar quita solo esa búsqueda", () => {
  assert.deepEqual(removeHistory(["a", "b", "c"], "b"), ["a", "c"]);
});

test("sugiere primero los comercios más repetidos y completa con ideas", () => {
  const out = suggestions(["Oxxo", "oxxo", "Netflix", "OXXO", "Netflix", "Taquería"], 4);
  assert.deepEqual(out.slice(0, 3), ["Oxxo", "Netflix", "Taquería"]);
  assert.equal(out.length, 4);
  assert.ok(DEFAULT_IDEAS.includes(out[3]));
});

test("sin gastos solo salen las ideas generales", () => {
  assert.deepEqual(suggestions([]), DEFAULT_IDEAS);
});
