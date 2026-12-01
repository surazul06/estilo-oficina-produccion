import { test, expect } from "bun:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { opDePrueba } from "../domain/op-fixtura";
import { leerOrdenDePedido } from "../domain/op-parser";
import { extraerFragmentos, type PdfJsMinimo } from "./pdf-fragmentos";

/** Un PDF de verdad (no una simulación): el texto de la OP de prueba escrito en sus posiciones. */
async function pdfDeLaOp(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fuente = await doc.embedFont(StandardFonts.Helvetica);
  const paginas = [doc.addPage([842, 595]), doc.addPage([842, 595])];
  for (const f of opDePrueba()) paginas[f.pagina - 1]!.drawText(f.texto, { x: f.x, y: f.y, size: 8, font: fuente });
  return doc.save();
}

test("extrae el texto del PDF con su posición y página", async () => {
  const frags = await extraerFragmentos(pdfjs as unknown as PdfJsMinimo, await pdfDeLaOp());
  expect(frags.length).toBeGreaterThan(40);
  const orden = frags.find((f) => f.texto === "Z0100-164" && f.pagina === 1);
  expect(orden).toBeTruthy();
  expect(Math.round(orden!.x)).toBe(381);
  expect(Math.round(orden!.y)).toBe(454);
  expect(frags.some((f) => f.pagina === 2 && f.texto.startsWith("FICHA DE COLORES"))).toBe(true);
});

test("de punta a punta: un PDF real → fragmentos → ítems, cantidades y colores de la OP", async () => {
  const frags = await extraerFragmentos(pdfjs as unknown as PdfJsMinimo, await pdfDeLaOp());
  const r = leerOrdenDePedido(frags);
  expect(r.codigoOp).toBe("Z0100-164");
  expect(r.items.map((i) => [i.numero, i.cantidad])).toEqual([[1, 20], [2, 11], [3, 10]]);
  expect(r.items[0]!.colores.melamina).toBe("Haya");
  expect(r.items[2]!.colores).toMatchObject({ asiento: "Negro", metal: "RAL negro texturado" });
});

test("no daña el buffer del llamador (se puede leer dos veces el mismo archivo)", async () => {
  const datos = await pdfDeLaOp();
  await extraerFragmentos(pdfjs as unknown as PdfJsMinimo, datos);
  expect((await extraerFragmentos(pdfjs as unknown as PdfJsMinimo, datos)).length).toBeGreaterThan(40);
});

test("un archivo que no es un PDF falla con un error, no se cuelga", async () => {
  await expect(extraerFragmentos(pdfjs as unknown as PdfJsMinimo, new TextEncoder().encode("esto no es un pdf"))).rejects.toThrow();
});
