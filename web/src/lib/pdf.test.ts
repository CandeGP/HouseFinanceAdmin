import { test } from "node:test";
import assert from "node:assert/strict";
import { linesFromItems } from "./pdf.ts";

test("arma renglones de arriba hacia abajo y de izquierda a derecha", () => {
  const item = (str: string, x: number, y: number) => ({ str, x, y, width: str.length * 5 });
  const text = linesFromItems([item("$70.00", 300, 500), item("2026-08-24", 10, 501), item("Fecha", 10, 700), item("de corte", 38, 700), item(" ", 90, 700)]);
  assert.equal(text, "Fecha de corte\n2026-08-24 $70.00");
});
