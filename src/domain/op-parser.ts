import { normalizarTexto } from "./texto";
import type { ClaveColor } from "./tipos";

/** Un trozo de texto del PDF con su posición (origen abajo a la izquierda, como en PDF). */
export interface Fragmento { texto: string; x: number; y: number; ancho: number; pagina: number }

export interface ItemOP {
  numero: number;
  cantidad: number | null;
  unidad: string;
  descripcion: string;
  /** Código del mueble de la columna «Cód.» de la tabla (S-B1), si se pudo leer. */
  codigo: string | null;
  pagina: number;
  colores: Partial<Record<ClaveColor, string>>;
}
export interface ResultadoOP {
  codigoOp: string | null;
  cliente: string | null;
  proyecto: string | null;
  fechaInicio: string | null;
  fechaDespacho: string | null;
  items: ItemOP[];
  /** Filas de la tabla cuyo número de ítem no se pudo leer: no están en `items`, así que importar así dejaría la OP incompleta. */
  filasSinLeer: number;
  /** Total que el propio documento imprime bajo las cantidades; sirve para verificar la lectura. */
  totalDeclarado: number | null;
  avisos: string[];
}

const norm = (s: string) => normalizarTexto(s).trim();
const entero = (s: string) => /^\d{1,4}$/.test(s.trim());
const mismaFila = (a: number, b: number, tol = 3) => Math.abs(a - b) <= tol;
/** Distancia vertical máxima para que un trozo de texto pertenezca a la fila de un número de ítem. */
const ALTO_FILA = 13;

function lineas(frags: Fragmento[]): string {
  // De arriba hacia abajo; en una misma línea, de izquierda a derecha.
  const orden = [...frags].sort((a, b) => b.y - a.y || a.x - b.x);
  const filas: Fragmento[][] = [];
  for (const fr of orden) {
    const ultima = filas.at(-1);
    if (ultima && mismaFila(ultima[0]!.y, fr.y, 2)) ultima.push(fr);
    else filas.push([fr]);
  }
  return filas.map((fila) => fila.sort((a, b) => a.x - b.x).map((x) => x.texto.trim()).join(" ")).join(" ").replace(/\s+/g, " ").trim();
}

function fechaIso(s: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
  if (!m) return null;
  const [, d, mes, a] = m;
  return `${a}-${mes!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
}

/** Los colores se escriben en mayúsculas en la ficha: «HAYA» → «Haya», «RAL NEGRO TEXTURADO» → «RAL negro texturado». */
function formatoColor(s: string): string {
  const t = s.replace(/\s+/g, " ").trim().toLowerCase();
  return (t.charAt(0).toUpperCase() + t.slice(1)).replace(/\bral\b/gi, "RAL");
}

interface Anclas { numero: number; y: number }

/** Los números 1, 2, 3… en la columna de ítems, en orden de arriba hacia abajo y consecutivos. */
function anclasDeItems(frags: Fragmento[], limiteX: number, yMax: number, conocidos?: Set<number>, primero = 1): Anclas[] {
  const candidatos = frags
    .filter((f) => f.x < limiteX && f.y < yMax && entero(f.texto))
    .sort((a, b) => b.y - a.y);
  const anclas: Anclas[] = [];
  for (const c of candidatos) {
    const n = Number(c.texto);
    // En la tabla de ítems la numeración es 1, 2, 3… seguida (así no se confunde con números de página).
    // En la ficha de colores basta con que sea un ítem ya conocido: puede traer solo algunos.
    const vale = conocidos ? conocidos.has(n) : n === (anclas.at(-1)?.numero ?? primero - 1) + 1;
    if (vale && !anclas.some((a) => a.numero === n)) anclas.push({ numero: n, y: c.y });
  }
  return anclas;
}

function filaMasCercana(y: number, anclas: Anclas[]): number {
  let mejor = -1;
  let dist = Infinity;
  anclas.forEach((a, i) => { const d = Math.abs(y - a.y); if (d < dist) { dist = d; mejor = i; } });
  return dist <= ALTO_FILA ? mejor : -1;
}

function leerCabecera(p1: Fragmento[]) {
  const derecha = (etiqueta: Fragmento) =>
    p1.filter((f) => mismaFila(f.y, etiqueta.y, 3) && f.x > etiqueta.x + etiqueta.ancho - 1).sort((a, b) => a.x - b.x);
  const por = (texto: string) => p1.find((f) => norm(f.texto).startsWith(texto));

  const codigoOp = p1.map((f) => f.texto.trim()).find((t) => /^[A-Z]\d{4}-\d{2,4}$/.test(t)) ?? null;
  const cl = por("cliente");
  const pr = por("proyecto");
  const ini = por("fecha de inicio");
  const desp = p1.find((f) => norm(f.texto).startsWith("despacho"));
  const fechasDe = (etiqueta: Fragmento | undefined, tol: number) =>
    etiqueta ? p1.filter((f) => mismaFila(f.y, etiqueta.y, tol) && f.x > etiqueta.x + etiqueta.ancho - 1 && fechaIso(f.texto)).sort((a, b) => a.x - b.x) : [];
  return {
    codigoOp,
    cliente: cl ? lineas(derecha(cl)) || null : null,
    proyecto: pr ? lineas(derecha(pr)) || null : null,
    fechaInicio: ini ? fechaIso(fechasDe(ini, 3)[0]?.texto ?? "") : null,
    fechaDespacho: desp ? fechaIso(fechasDe(desp, 10)[0]?.texto ?? "") : null,
  };
}

/**
 * Lee una Orden de Pedido (la tabla de ítems y la ficha de colores) a partir de los trozos de texto del PDF.
 * Es una lectura por posiciones, sin IA: lo que no encuentra queda vacío y se avisa; nunca inventa un dato.
 */
export function leerOrdenDePedido(fragmentos: Fragmento[]): ResultadoOP {
  const avisos: string[] = [];
  const paginas = [...new Set(fragmentos.map((f) => f.pagina))].sort((a, b) => a - b);
  const dePagina = (p: number) => fragmentos.filter((f) => f.pagina === p);

  // --- Tabla de ítems: la primera página con los encabezados ITEM y CANTIDAD en la misma línea.
  const items: ItemOP[] = [];
  let totalDeclarado: number | null = null;
  let paginaTabla: number | null = null;
  let filasSinLeer = 0;
  // Una tabla larga sigue en otras páginas con sus encabezados repetidos: se leen todas, y la numeración continúa.
  for (const p of paginas) {
    const frags = dePagina(p);
    const hItem = frags.find((f) => norm(f.texto) === "item");
    const hCant = hItem && frags.find((f) => norm(f.texto) === "cantidad" && mismaFila(f.y, hItem.y));
    if (!hItem || !hCant) continue;
    if (norm(frags.find((f) => norm(f.texto).startsWith("ficha de colores"))?.texto ?? "") !== "") continue; // esta es la ficha, no la tabla
    paginaTabla ??= p;
    const hCod = frags.find((f) => /^cod/.test(norm(f.texto)) && mismaFila(f.y, hItem.y));
    const hUm = frags.find((f) => norm(f.texto) === "u.m" && mismaFila(f.y, hItem.y));
    const limItem = (hCod?.x ?? hItem.x + 40) - 5;
    const limUm = (hUm?.x ?? hCant.x - 40) - 12;
    const limCantDesde = hCant.x - 8;
    const limDesc = hCant.x + hCant.ancho + 2;

    const anclas = anclasDeItems(frags, limItem, hItem.y - 2, undefined, (items.at(-1)?.numero ?? 0) + 1);
    const filas = anclas.map((a) => ({ a, cod: [] as Fragmento[], cant: [] as Fragmento[], um: [] as Fragmento[], desc: [] as Fragmento[] }));
    const ultimaY = anclas.at(-1)?.y ?? 0;
    for (const f of frags) {
      if (f.y >= hItem.y - 2 || f.x < limItem) continue;
      if (norm(f.texto) === "plano") continue;
      const i = filaMasCercana(f.y, anclas);
      if (f.x >= limCantDesde && f.x < limDesc && entero(f.texto) && f.y < ultimaY - 6 && i === anclas.length - 1) {
        totalDeclarado ??= Number(f.texto); // el total impreso bajo la última fila
        continue;
      }
      if (i < 0) {
        // Cada fila trae su «unidad»: una que no pertenece a ningún número de ítem leído es una fila perdida.
        if (f.x >= limUm && f.x < limCantDesde) filasSinLeer++;
        continue;
      }
      if (f.x >= limDesc) filas[i]!.desc.push(f);
      else if (f.x >= limCantDesde) filas[i]!.cant.push(f);
      else if (f.x >= limUm) filas[i]!.um.push(f);
      else if (hCod) filas[i]!.cod.push(f);
    }
    for (const fila of filas) {
      const c = fila.cant.filter((x) => entero(x.texto)).sort((a, b) => Math.abs(a.y - fila.a.y) - Math.abs(b.y - fila.a.y))[0];
      const cantidad = c ? Number(c.texto) : null;
      items.push({
        // Una cantidad 0 no es válida: se trata como no legible.
        numero: fila.a.numero, cantidad: cantidad !== null && cantidad > 0 ? cantidad : null, unidad: lineas(fila.um).toLowerCase() || "unidad",
        descripcion: lineas(fila.desc), codigo: lineas(fila.cod) || null, pagina: p, colores: {},
      });
      if (!c) avisos.push(`Ítem ${fila.a.numero}: no pude leer la cantidad.`);
      else if (!(cantidad! > 0)) avisos.push(`Ítem ${fila.a.numero}: la cantidad leída es 0; revisa la cantidad.`);
    }
  }

  if (items.length === 0) {
    return { codigoOp: null, cliente: null, proyecto: null, fechaInicio: null, fechaDespacho: null, items, filasSinLeer, totalDeclarado, avisos: ["No encontré la tabla de ítems. ¿Es una Orden de Pedido en PDF con texto (no una foto)?"] };
  }
  if (filasSinLeer > 0) avisos.push(`${filasSinLeer} ${filasSinLeer === 1 ? "fila de la tabla tiene" : "filas de la tabla tienen"} un número de ítem que no pude leer y no se importaría${filasSinLeer === 1 ? "" : "n"}. Revisa el PDF antes de crear el proyecto.`);
  const suma = items.reduce((s, i) => s + (i.cantidad ?? 0), 0);
  if (totalDeclarado !== null && suma !== totalDeclarado) avisos.push(`La suma de las cantidades (${suma}) no coincide con el total del documento (${totalDeclarado}). Revisa las cantidades.`);

  // --- Ficha de colores.
  const titulo = fragmentos.find((f) => norm(f.texto).startsWith("ficha de colores"));
  let colorLeida = false;
  if (titulo) {
    const frags = dePagina(titulo.pagina).filter((f) => f.y < titulo.y);
    const hItem = frags.find((f) => norm(f.texto) === "item");
    const col = (nombre: string) => hItem && frags.find((f) => norm(f.texto) === nombre && mismaFila(f.y, hItem.y));
    const hCant = col("cantidad");
    const cols: { clave: ClaveColor; h: Fragmento }[] = (["asiento", "respaldo", "melamina", "canto", "metalico", "regatones"] as const)
      .flatMap((n) => { const h = col(n); return h ? [{ clave: ({ metalico: "metal", regatones: "regaton" } as Record<string, ClaveColor>)[n] ?? (n as ClaveColor), h }] : []; });
    if (hItem && hCant && cols.length > 0) {
      const hCod = frags.find((f) => /^cod/.test(norm(f.texto)) && mismaFila(f.y, hItem.y));
      const limItem = (hCod?.x ?? hItem.x + 40) - 5;
      const desde = Math.min(...cols.map((c) => c.h.x)) - 12;
      const anclas = anclasDeItems(frags, limItem, hItem.y - 2, new Set(items.map((i) => i.numero)));
      const celdas = new Map<string, Fragmento[]>();
      for (const f of frags) {
        if (f.y >= hItem.y - 2 || f.x < desde) continue;
        const i = filaMasCercana(f.y, anclas);
        if (i < 0) continue;
        const centro = f.x + f.ancho / 2;
        const c = cols.reduce((m, x) => (Math.abs(centro - (x.h.x + x.h.ancho / 2)) < Math.abs(centro - (m.h.x + m.h.ancho / 2)) ? x : m));
        const k = `${anclas[i]!.numero}|${c.clave}`;
        celdas.set(k, [...(celdas.get(k) ?? []), f]);
      }
      for (const [k, frs] of celdas) {
        const [num, clave0] = k.split("|") as [string, ClaveColor];
        let t = lineas(frs);
        // Un color RAL es pintura de metal, aunque la celda de la ficha esté combinada y caiga en otra columna.
        const clave: ClaveColor = clave0 !== "regaton" && /^ral\b/i.test(t) ? "metal" : clave0;
        if (clave === "melamina") t = t.replace(/melamina\s*\d+\s*mm/gi, "").replace(/\bcolor\b/gi, "");
        t = t.replace(/\s+/g, " ").trim();
        if (t === "" || /^[-–—]+$/.test(t)) continue;
        const item = items.find((x) => x.numero === Number(num));
        if (item) { item.colores[clave] = formatoColor(t); colorLeida = true; }
      }
    }
  }
  if (!colorLeida) avisos.push("No encontré la ficha de colores: los colores de los ítems quedan por completar.");

  const p1 = dePagina(paginaTabla ?? paginas[0]!);
  return { ...leerCabecera(p1), items, filasSinLeer, totalDeclarado, avisos };
}
