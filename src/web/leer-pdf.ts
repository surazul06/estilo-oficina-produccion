import type { Fragmento } from "../domain/op-parser";
import { extraerFragmentos, type PdfJsMinimo } from "../lib/pdf-fragmentos";

export type LectorDePdf = (archivo: File) => Promise<Fragmento[]>;

/** Lee el PDF en el propio navegador: el archivo no sale de la computadora para leerse. pdf.js se carga solo cuando se necesita. */
let lector: LectorDePdf = async (archivo) => {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  return extraerFragmentos(pdfjs as unknown as PdfJsMinimo, new Uint8Array(await archivo.arrayBuffer()));
};

export const leerPdf: LectorDePdf = (archivo) => lector(archivo);
/** Solo para pruebas: cambia el lector por uno que no necesita un PDF real. */
export function usarLectorDePdf(nuevo: LectorDePdf) { lector = nuevo; }
