import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { detectCardPayments, merchantSimilarity, parseStatement, parseStatementDate, previousCutoff, reconcile } from "./statement.ts";

// Mismos estados ficticios que las pruebas de Android: si el lector de allá cambia, esto lo detecta.
const android = (file: string) =>
  readFileSync(new URL(`../../../android/app/src/test/java/mx/finanzas/pareja/domain/${file}`, import.meta.url), "utf8");
const fixtures = (file: string) =>
  [...android(file).matchAll(/val (\w+) = """\r?\n([\s\S]*?)"""\.trimIndent\(\)/g)].reduce<Record<string, string>>(
    (all, [, name, body]) => ({ ...all, [name]: body.replaceAll("${'$'}", "$").split(/\r?\n/).map((l) => l.trim()).join("\n") }),
    {},
  );

const { rappi, plata, bbva, nu } = fixtures("StatementParserTest.kt");
const banamex = fixtures("StatementParserBanamexTest.kt").text;

test("fechas de los distintos bancos", () => {
  assert.equal(parseStatementDate("21-sept-2026"), "2026-09-21");
  assert.equal(parseStatementDate("11 OCT 2026"), "2026-10-11");
  assert.equal(parseStatementDate("31-feb-2026"), null);
  assert.equal(parseStatement("no es un estado de cuenta"), null);
});

test("cabecera, movimientos y compras a meses por banco", () => {
  const r = parseStatement(rappi)!;
  assert.deepEqual(
    [r.summary.bank, r.summary.cardLast4, r.summary.cutoffDate, r.summary.dueDate, r.summary.creditLimit, r.summary.minimumPayment],
    ["Rappi", "1111", "2026-09-21", "2026-10-12", 34000, 300],
  );
  assert.deepEqual(r.movements.map((m) => m.amount), [70, 90, -6071.12]);
  assert.equal(r.movements[0].description, "DLO*UBER RIDE");

  const p = parseStatement(plata)!;
  assert.equal(p.movements[0].description, "PAYPAL *EJEMPLO TWITCH");
  assert.equal(p.movements[0].cardLast4, "5841");
  assert.deepEqual([p.installments[0].originalAmount, p.installments[0].current, p.installments[0].total], [2034, 2, 3]);

  const b = parseStatement(bbva)!;
  assert.deepEqual(b.movements.map((m) => m.isInstallmentCharge), [false, true, false]);
  assert.equal(b.movements[1].cardLast4, "4223");
  assert.equal(b.summary.minimumPayment, 1156.25);

  const n = parseStatement(nu)!;
  assert.equal(n.movements[0].cardLast4, "3974");
  assert.deepEqual([n.installments[0].originalAmount, n.installments[0].total], [6998, 6]);
});

test("Banamex reconstruye las compras a meses desde los cargos", () => {
  const parsed = parseStatement(banamex)!;
  const mp = parsed.installments.find((i) => i.description === "MERCADO PAGO")!;
  assert.deepEqual([mp.originalAmount, mp.current, mp.total], [4247.28, 11, 12]);
  assert.equal(parsed.movements.filter((m) => m.isInstallmentCharge).length, 3);
});

test("la conciliación no propone lo ya registrado y empareja un gasto una sola vez", () => {
  const parsed = parseStatement(rappi)!;
  const tx = { id: "a", card_id: "c", merchant: "Uber", amount: 70, occurred_at: "2026-08-24", payment_mode: "contado" as const };
  const result = reconcile(parsed, [tx, { ...tx, id: "other-card", card_id: "x", amount: 90 }], "c");
  assert.equal(result.matched.length, 1);
  assert.deepEqual(result.missingInApp.map((m) => m.amount), [90]);
  assert.ok(merchantSimilarity("MERPAGO*TIENDA", "Mercado Pago Tienda") > 0.9);
});

test("los pagos del estado van al corte anterior y no se duplican", () => {
  const parsed = parseStatement(rappi)!;
  assert.equal(previousCutoff(parsed.summary), "2026-08-21");
  assert.equal(detectCardPayments(parsed.movements, [])[0].alreadyRegistered, false);
  assert.equal(detectCardPayments(parsed.movements, [{ amount: 6071.12 }])[0].alreadyRegistered, true);
});

test("BBVA: no se confunde con Plata y toma la fecha límite escrita arriba de su etiqueta", () => {
  const s = parseStatement([
    "Fecha de corte: 04-oct-2026", "1 lunes, 26-oct-2026", "Fecha límite de pago:",
    "BBVA MEXICO, S.A.", "Plata (Banco Plata) https://bancoplata.mx/es",
  ].join("\n"))!.summary;
  assert.equal(s.bank, "BBVA");
  assert.equal(s.dueDate, "2026-10-26");
});
