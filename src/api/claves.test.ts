import { test, expect } from "bun:test";
import { generarClave } from "./claves";

test("la clave tiene el formato esperado y largo suficiente para Better Auth (mínimo 8)", () => {
  expect(generarClave()).toMatch(/^est-[abcdefghjkmnpqrstuvwxyz23456789]{8}$/);
});

test("las claves no se repiten", () => {
  expect(new Set(Array.from({ length: 200 }, generarClave)).size).toBe(200);
});
