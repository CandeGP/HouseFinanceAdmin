import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyAllowance } from "./allowance.ts";

test("reparte el margen entre los días que faltan, contando hoy; sin margen es cero", () => {
  assert.deepEqual(dailyAllowance(20000, 12000, 1500, "2026-12-16"), { margin: 6500, perDay: 406.25, daysLeft: 16 });
  assert.deepEqual(dailyAllowance(5000, 6000, 0, "2026-12-31"), { margin: -1000, perDay: 0, daysLeft: 1 });
});
