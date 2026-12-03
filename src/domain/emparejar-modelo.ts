import { normalizarTexto } from "./texto";
import { tiposCompatibles } from "./tipo-mueble";

export interface ModeloBiblioteca {
  modeloId: string;
  /** Versión validada más reciente; null si el modelo todavía no tiene una. */
  versionId: string | null;
  codigo: string;
  nombre: string;
  /** Categoría del modelo (mesa, silla…): permite descartar modelos de otro tipo de mueble. */
  categoria?: string;
}
export interface Emparejamiento {
  modeloId: string;
  versionId: string | null;
  puntaje: number;
  /** alta: se parece mucho y las medidas coinciden; media: se parece, conviene confirmar. */
  confianza: "alta" | "media";
}

const PALABRAS_VACIAS = new Set(["con", "para", "del", "las", "los", "una", "uno", "por", "mm", "cm", "unidad", "unidades", "color", "tipo", "modelo"]);
const SINONIMOS: Record<string, string> = { melamine: "melamina", docente: "docente", alumno: "alumno" };

/** Medidas como «65x65x80»; admite ×, espacios y comas decimales. */
function medidas(texto: string): Set<string> {
  const t = texto.toLowerCase().replace(/×/g, "x").replace(/,/g, ".");
  const salida = new Set<string>();
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/g)) {
    salida.add([m[1], m[2], m[3]].filter(Boolean).map((n) => String(Number(n))).join("x"));
  }
  return salida;
}

function palabras(texto: string): Set<string> {
  const limpio = normalizarTexto(texto.replace(/×/g, "x")).replace(/\d+(?:[.,]\d+)?\s*x\s*\d+(?:[.,]\d+)?(?:\s*x\s*\d+(?:[.,]\d+)?)?/g, " ");
  const salida = new Set<string>();
  for (const w of limpio.split(/[^a-zñ]+/)) {
    if (w.length < 3 || PALABRAS_VACIAS.has(w)) continue;
    let p = SINONIMOS[w] ?? w;
    if (p.length > 4 && p.endsWith("s")) p = p.slice(0, -1); // mesas → mesa
    salida.add(p);
  }
  return salida;
}

/** Cuánto se parece una descripción de la OP a un modelo de la biblioteca (0 a 1). */
function puntaje(descripcion: string, modelo: ModeloBiblioteca): { valor: number; medidasCoinciden: boolean } {
  const a = palabras(descripcion);
  const b = palabras(modelo.nombre);
  if (a.size === 0 || b.size === 0) return { valor: 0, medidasCoinciden: false };
  const comunes = [...b].filter((w) => a.has(w)).length;
  const cobertura = comunes / b.size;                       // ¿aparecen en la OP las palabras del modelo?
  const jaccard = comunes / (a.size + b.size - comunes);
  let valor = 0.6 * cobertura + 0.4 * jaccard;

  const ma = medidas(descripcion);
  const mb = medidas(modelo.nombre);
  let medidasCoinciden = false;
  if (ma.size > 0 && mb.size > 0) {
    medidasCoinciden = [...mb].some((m) => ma.has(m));
    valor = medidasCoinciden ? Math.min(1, valor + 0.2) : valor * 0.4; // otra medida = otro modelo
  }
  return { valor, medidasCoinciden };
}

/**
 * Busca en la biblioteca el modelo que corresponde a la descripción de un ítem de la OP.
 * Prefiere no emparejar a emparejar mal: si no se parece lo suficiente, devuelve null.
 */
export function emparejarModelo(descripcion: string, biblioteca: ModeloBiblioteca[]): Emparejamiento | null {
  let mejor: { modelo: ModeloBiblioteca; valor: number; medidasCoinciden: boolean } | null = null;
  for (const modelo of biblioteca) {
    // Un escritorio no es una mesa aunque se parezcan las palabras y las medidas.
    if (!tiposCompatibles(descripcion, { categoria: modelo.categoria ?? "", nombre: modelo.nombre })) continue;
    const p = puntaje(descripcion, modelo);
    if (!mejor || p.valor > mejor.valor) mejor = { modelo, ...p };
  }
  if (!mejor || mejor.valor < 0.5) return null;
  const alta = mejor.valor >= 0.7 && (mejor.medidasCoinciden || medidas(mejor.modelo.nombre).size === 0);
  return { modeloId: mejor.modelo.modeloId, versionId: mejor.modelo.versionId, puntaje: Math.round(mejor.valor * 100) / 100, confianza: alta ? "alta" : "media" };
}
