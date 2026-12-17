import { test } from "node:test";
import assert from "node:assert/strict";
import { clearOffline, flushQueue, loadSnapshot, queueExpense, queuedExpenses, saveSnapshot } from "./offline.ts";

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};

test("el snapshot solo se devuelve a la misma persona y se borra al salir", () => {
  const s = memory();
  saveSnapshot("u1", { total: 5 }, s);
  assert.deepEqual(loadSnapshot("u1", s), { total: 5 });
  assert.equal(loadSnapshot("u2", s), null);
  clearOffline(s);
  assert.equal(loadSnapshot("u1", s), null);
});

test("la cola envía en orden, conserva lo que falla y detiene los siguientes", async () => {
  const s = memory();
  [1, 2, 3].forEach((n) => queueExpense({ n }, n, s));
  const sentRows: unknown[] = [];
  const sent = await flushQueue(async (row) => (row.n === 2 ? false : (sentRows.push(row.n), true)), s);
  assert.equal(sent, 1);
  assert.deepEqual(sentRows, [1]);
  assert.deepEqual(queuedExpenses(s).map((q) => q.row.n), [2, 3]); // el 3 espera a que el 2 salga
  assert.equal(await flushQueue(async () => true, s), 2);
  assert.equal(queuedExpenses(s).length, 0);
});
