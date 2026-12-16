import { test } from "node:test";
import assert from "node:assert/strict";
import { userMessage, validateAccount } from "./auth.ts";

test("pide nombre, correo y contraseña de 6 o más", () => {
  assert.equal(validateAccount("a@b.mx", "123456"), null);
  assert.equal(validateAccount("a@b.mx", "12345"), "La contraseña debe tener al menos 6 caracteres");
  assert.equal(validateAccount(" ", "123456"), "Escribe tu correo");
  assert.equal(validateAccount("a@b.mx", "123456", " "), "Escribe tu nombre");
});

test("los errores conocidos se traducen y los demás no se muestran crudos", () => {
  assert.equal(userMessage("User already registered"), "Ese correo ya está registrado");
  assert.equal(userMessage("household is full"), "Este hogar ya tiene el máximo de miembros");
  assert.equal(userMessage("relation x at https://interno"), "Ocurrió un error inesperado");
});
