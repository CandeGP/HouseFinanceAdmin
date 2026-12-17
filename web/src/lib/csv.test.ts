import { test } from "node:test";
import assert from "node:assert/strict";
import { toCsv } from "./csv.ts";

test("escapa comas y comillas, deja vacíos los nulos y neutraliza fórmulas", () => {
  const csv = toCsv([["Comercio", "Monto"], ['Tienda "Uno", Sur', 95.5], ["=HYPERLINK(1)", null], ["-Cargo", 10]]);
  assert.equal(csv, '\uFEFFComercio,Monto\r\n"Tienda ""Uno"", Sur",95.5\r\n\'=HYPERLINK(1),\r\n\'-Cargo,10\r\n');
});
