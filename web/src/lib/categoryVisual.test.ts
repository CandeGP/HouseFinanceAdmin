import assert from "node:assert/strict";
import { test } from "node:test";
import { categoryVisual } from "./categoryVisual.ts";

test("deduce ícono y color por el nombre, como Android", () => {
  assert.deepEqual(categoryVisual("Supermercado"), { glyph: "cart", color: "#8B7CFF" });
  assert.equal(categoryVisual("Comida y restaurantes").glyph, "restaurant");
  assert.equal(categoryVisual("Gasolina").glyph, "car");
  assert.equal(categoryVisual("Servicios y suscripciones").glyph, "movie", "«suscrip» gana a «servicio» por el orden de las reglas");
  assert.equal(categoryVisual("Hogar").glyph, "home");
});

test("sin nombre es un recibo y con nombre desconocido es la categoría genérica", () => {
  assert.equal(categoryVisual(null).glyph, "receipt");
  assert.equal(categoryVisual("Regalos").glyph, "category");
});
