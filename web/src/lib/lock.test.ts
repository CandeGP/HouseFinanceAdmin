import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldLock } from "./lock.ts";

test("bloquea al arrancar y tras un minuto fuera; un cambio rápido de app no bloquea; sin activar nunca", () => {
  assert.equal(shouldLock(true, null, 1_000), true);
  assert.equal(shouldLock(true, 0, 59_999), false);
  assert.equal(shouldLock(true, 0, 60_000), true);
  assert.equal(shouldLock(false, null, 1_000), false);
});
