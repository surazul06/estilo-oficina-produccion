import type { PaginaOP } from "../domain/fichas-op";

export interface FichasAbiertas {
  /** Cuánto texto tiene cada página (para saber cuáles son fichas de muebles). */
  paginas: PaginaOP[];
  /** La página completa como imagen JPEG: la ficha técnica del mueble. */
  generar(pagina: number): Promise<Blob>;
}
export type AbridorDeFichas = (archivo: File) => Promise<FichasAbiertas>;

const LADO_FICHA = 1600; // píxeles del lado mayor: se lee bien en pantalla sin pesar de más (150–250 KB)

function aBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, falla) => canvas.toBlob((b) => (b ? ok(b) : falla(new Error("No se pudo crear la imagen"))), "image/jpeg", 0.82));
}

/** Abre la OP en el navegador (el archivo no sale de la computadora). pdf.js se carga solo cuando se necesita. */
export const abrirFichas: AbridorDeFichas = async (archivo) => {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()), useSystemFonts: true, isEvalSupported: false, verbosity: 0 }).promise;

  const paginas: PaginaOP[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const texto = (await (await pdf.getPage(n)).getTextContent()).items as { str?: string; transform?: number[] }[];
    const frags = texto.filter((i) => typeof i.str === "string" && i.str.trim() !== "" && i.transform);
    // El encabezado es lo de más arriba en la página (el orden interno del PDF no sigue la posición).
    const arriba = [...frags].sort((a, b) => b.transform![5]! - a.transform![5]! || a.transform![4]! - b.transform![4]!);
    paginas.push({ pagina: n, fragmentos: frags.length, encabezado: arriba.slice(0, 6).map((i) => i.str).join(" "), texto: frags.map((i) => i.str).join(" | ") });
  }

  return {
    paginas,
    async generar(numero) {
      const pagina = await pdf.getPage(numero);
      const base = pagina.getViewport({ scale: 1 });
      const vista = pagina.getViewport({ scale: LADO_FICHA / Math.max(base.width, base.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(vista.width);
      canvas.height = Math.round(vista.height);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff"; // el PDF no pinta fondo: sin esto quedaría transparente y negro al guardarlo
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pagina.render({ canvasContext: ctx, viewport: vista }).promise;
      return aBlob(canvas);
    },
  };
};

let abridor: AbridorDeFichas = abrirFichas;
export const abrirFichasDe: AbridorDeFichas = (archivo) => abridor(archivo);
/** Solo para pruebas: cambia el lector de fichas por uno que no necesita un PDF ni un lienzo reales. */
export function usarAbridorDeFichas(nuevo: AbridorDeFichas) { abridor = nuevo; }
