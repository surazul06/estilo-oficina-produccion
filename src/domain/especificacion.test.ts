import { expect, test } from "bun:test";
import { especificacionDeDescripcion } from "./especificacion";

test("lee material y medida del título de la OP", () => {
  expect(especificacionDeDescripcion("SILLA DOCENTE EN POLIPROPILENO ERGONOMICO SOBRE ESTRUCTURA METALICA (40x40,h=86cm) (DOCENTE)"))
    .toEqual({ material: "Polipropileno", medida: "40x40, h=86 cm" });
});
test("sin datos claros devuelve null", () => {
  expect(especificacionDeDescripcion("MESA UNIPERSONAL")).toEqual({ material: null, medida: null });
  expect(especificacionDeDescripcion("MESA DE MELAMINA (DOCENTE)").medida).toBeNull();
});
