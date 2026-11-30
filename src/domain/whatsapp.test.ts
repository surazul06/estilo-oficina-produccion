import { test, expect } from "bun:test";
import { enlaceWhatsApp, resumenWhatsApp } from "./whatsapp";

test("el enlace de WhatsApp codifica tildes, porcentaje y saltos de línea", () =>
  expect(enlaceWhatsApp("Avance: 65 %\nÍtem M-01")).toBe("https://wa.me/?text=Avance%3A%2065%20%25%0A%C3%8Dtem%20M-01"));

test("el resumen lleva el proyecto, los ítems aprobados y cada faltante", () => {
  const t = resumenWhatsApp({ proyecto: "CETPRO Guadalupe", itemsAprobados: 5, itemsTotal: 12, faltantes: ["Melamina 18 mm Haya: 3.25", "Regatón: 12"] });
  expect(t).toContain("CETPRO Guadalupe");
  expect(t).toContain("5 de 12");
  expect(t).toContain("Melamina 18 mm Haya: 3.25");
  expect(t).toContain("Regatón: 12");
});

test("sin faltantes el resumen lo dice", () =>
  expect(resumenWhatsApp({ proyecto: "X", itemsAprobados: 1, itemsTotal: 1, faltantes: [] })).toContain("Sin faltantes"));

test("con materiales sin stock al día no dice 'Sin faltantes' y los lista", () => {
  const t = resumenWhatsApp({ proyecto: "X", itemsAprobados: 1, itemsTotal: 1, faltantes: [], sinDatoStock: ["Melamina 18 mm (Haya)"] });
  expect(t).not.toContain("Sin faltantes");
  expect(t).toContain("Melamina 18 mm (Haya)");
});

test("lista los optimizados que hay que revisar", () => {
  const t = resumenWhatsApp({ proyecto: "X", itemsAprobados: 1, itemsTotal: 1, faltantes: [], optimizadosPorRevisar: ["Melamina 18 mm (Negro)"] });
  expect(t).not.toContain("Sin faltantes");
  expect(t).toContain("Melamina 18 mm (Negro)");
});
