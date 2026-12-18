import assert from "node:assert/strict";
import { test } from "node:test";
import { arcOffsets, arcRadius, nearestIndex } from "./dockArc.ts";

test("cinco opciones forman un arco simétrico con la del centro arriba", () => {
  const points = arcOffsets(5, 150);
  assert.equal(points.length, 5);
  assert.ok(Math.abs(points[0].x + points[4].x) < 1e-9, "extremos espejo");
  assert.ok(Math.abs(points[1].x + points[3].x) < 1e-9);
  assert.ok(Math.abs(points[2].x) < 1e-9, "la del centro queda sobre el «+»");
  assert.ok(points[2].y < points[0].y, "la del centro está más arriba que los extremos");
  assert.ok(points[0].x < 0, "la primera opción va a la izquierda");
});

test("el radio se reduce en pantallas angostas y nunca pasa de 150", () => {
  assert.equal(arcRadius(500), 150);
  assert.equal(arcRadius(360), 150, "a 360 px ya cabe completo");
  assert.ok(arcRadius(320) < 150);
  assert.ok(arcRadius(320) * Math.cos((20 * Math.PI) / 180) + 38 <= 160 + 1e-9);
});

test("al deslizar elige la opción más cercana o ninguna si está lejos", () => {
  const centers = arcOffsets(5, 150);
  assert.equal(nearestIndex(centers, { x: centers[3].x + 5, y: centers[3].y }), 3);
  assert.equal(nearestIndex(centers, { x: 0, y: 0 }), null);
});
