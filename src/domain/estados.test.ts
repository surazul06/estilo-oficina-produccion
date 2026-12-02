import { test, expect } from "bun:test";
import { aplicarTransicion, transicionPermitida } from "./estados";
import { ErrorDominio } from "./errores";

test("diseno aprueba un ítem por revisar", () =>
  expect(aplicarTransicion({ estado: "por_revisar", revision: 1 }, "aprobado_tecnico", "diseno"))
    .toEqual({ estado: "aprobado_tecnico", revision: 1 }));

test("planta no puede aprobar", () => expect(transicionPermitida("por_revisar", "aprobado_tecnico", "planta")).toBe(false));

test("no se puede liberar un ítem por revisar", () => expect(transicionPermitida("por_revisar", "liberado", "coordinacion")).toBe(false));

test("coordinacion y gerencia liberan un ítem aprobado; planta no", () => {
  expect(transicionPermitida("aprobado_tecnico", "liberado", "coordinacion")).toBe(true);
  expect(transicionPermitida("aprobado_tecnico", "liberado", "gerencia")).toBe(true);
  expect(transicionPermitida("aprobado_tecnico", "liberado", "planta")).toBe(false);
});

test("ventas devuelve un observado a por revisar sin motivo", () =>
  expect(aplicarTransicion({ estado: "observado", revision: 1 }, "por_revisar", "ventas")).toEqual({ estado: "por_revisar", revision: 1 }));

test("reabrir un liberado sube la revisión y exige motivo", () => {
  expect(() => aplicarTransicion({ estado: "liberado", revision: 1 }, "por_revisar", "ventas")).toThrow(ErrorDominio);
  expect(aplicarTransicion({ estado: "liberado", revision: 1 }, "por_revisar", "ventas", "plano corregido"))
    .toEqual({ estado: "por_revisar", revision: 2 });
});

test("quitar la liberación sin motivo falla", () =>
  expect(() => aplicarTransicion({ estado: "liberado", revision: 1 }, "aprobado_tecnico", "coordinacion")).toThrow(ErrorDominio));

test("un motivo en blanco cuenta como ausente", () =>
  expect(() => aplicarTransicion({ estado: "liberado", revision: 1 }, "aprobado_tecnico", "coordinacion", "   ")).toThrow(ErrorDominio));

test("diseno devuelve un aprobado a observado solo con motivo", () => {
  expect(() => aplicarTransicion({ estado: "aprobado_tecnico", revision: 1 }, "observado", "diseno")).toThrow(ErrorDominio);
  expect(aplicarTransicion({ estado: "aprobado_tecnico", revision: 1 }, "observado", "diseno", "altura fuera de norma"))
    .toEqual({ estado: "observado", revision: 1 });
});

test("una transición no permitida lanza ErrorDominio", () =>
  expect(() => aplicarTransicion({ estado: "por_revisar", revision: 1 }, "liberado", "gerencia")).toThrow(ErrorDominio));

test("pasar al mismo estado no es una transición", () => expect(transicionPermitida("observado", "observado", "diseno")).toBe(false));

test("el administrador puede hacer cualquier transición válida, pero no una inválida", () => {
  expect(transicionPermitida("por_revisar", "aprobado_tecnico", "admin")).toBe(true);
  expect(transicionPermitida("aprobado_tecnico", "liberado", "admin")).toBe(true);
  expect(transicionPermitida("por_revisar", "liberado", "admin")).toBe(false);
});
