import type { Fragmento } from "../domain/op-parser";

/** Lo mínimo que se usa de pdf.js; así sirve igual en el navegador y en Bun/Node (y se puede probar). */
export interface PdfJsMinimo {
  getDocument(opciones: { data: Uint8Array; [k: string]: unknown }): { promise: Promise<{ numPages: number; getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }> }> };
}

/** Lee el texto de las primeras páginas con su posición. No usa IA ni internet. */
export async function extraerFragmentos(pdfjs: PdfJsMinimo, datos: Uint8Array, maxPaginas = 4): Promise<Fragmento[]> {
  // pdf.js se queda con el buffer que recibe; se le pasa una copia para no dañar el del llamador.
  const pdf = await pdfjs.getDocument({ data: datos.slice(), useSystemFonts: true, isEvalSupported: false, verbosity: 0 }).promise;
  const fragmentos: Fragmento[] = [];
  for (let pagina = 1; pagina <= Math.min(pdf.numPages, maxPaginas); pagina++) {
    const contenido = await (await pdf.getPage(pagina)).getTextContent();
    for (const i of contenido.items as { str?: string; transform?: number[]; width?: number }[]) {
      if (typeof i.str === "string" && i.str.trim() !== "" && i.transform) {
        fragmentos.push({ texto: i.str, x: i.transform[4]!, y: i.transform[5]!, ancho: i.width ?? i.str.length * 5, pagina });
      }
    }
  }
  return fragmentos;
}
