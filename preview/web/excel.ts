import { normalizarTexto } from "../../src/domain/texto";

/**
 * Lee el Excel oficial de Almacén (un libro con una hoja por familia: ACCESORIOS, INSUMOS, VIDRIOS, ALUMINIOS PERFILES).
 * Las hojas de accesorios e insumos son un conteo diario (ítem × fecha): el stock actual es el último día con datos.
 * La hoja de herramientas no es stock consumible y se omite. No toca la base: solo devuelve qué materiales y cantidades trae el archivo.
 */
export type Celda = string | number | boolean | Date | null | undefined;
export interface Hoja { sheet: string; data: Celda[][] }

export type TipoMaterialExcel = "accesorio" | "insumo" | "pintura" | "tubo" | "otro" | "perfil" | "vidrio" | "acrilico" | "melamina";
export interface ItemExcel {
  hoja: string; fila: number; nombre: string; color: string | null; cantidad: number; unidad: string; tipo: TipoMaterialExcel;
  /** Día al que corresponde el dato (el último con número para ese ítem). */
  fecha: Date | null; serie?:unknown[];cell?:string;detalle?: string; piezas?: {l:number;n:number;w:number}[];
}
export interface LecturaExcel { items: ItemExcel[]; avisos: string[]; hojasOmitidas: string[] }

const texto = (v: Celda): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const numero = (v: Celda): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const esFecha = (v: Celda): v is Date => v instanceof Date && !Number.isNaN(v.getTime());
const redondear = (n: number) => Math.round(n * 100) / 100;
const capitalizar = (s: string) => (s === "" ? s : s[0]!.toUpperCase() + s.slice(1).toLowerCase());

/** Unidad en la que se cuenta, según lo que dice el nombre («x caja», «par», «galón»…). */
export function unidadDe(nombre: string): string {
  const n = normalizarTexto(nombre);
  if (/\bcaja\b/.test(n)) return "caja";
  if (/\bgalon\b/.test(n)) return "galón";
  if (/\bbolsa\b/.test(n)) return "bolsa";
  if (/\bbalde\b/.test(n)) return "balde";
  if (/^par\b/.test(n)) return "par";
  return "unidad";
}

/** «BISAGRAS» + «LATERALES» → «BISAGRAS LATERALES»; si el ítem ya dice el grupo («CORNIFIX BLANCO»), no se repite. */
export function nombreCompleto(grupo: string, item: string): string {
  const g = grupo.replace(/\s+x\s+caja\b/i, "").trim();
  if (g === "") return item;
  const gn = normalizarTexto(g), inn = normalizarTexto(item);
  const raices = [gn, gn.replace(/es$/, ""), gn.replace(/s$/, "")];
  if (raices.some((r) => r.length >= 4 && inn.includes(r))) return item;
  // «PINTURA AEROSOL» + «AEROSOL BLANCO» → «PINTURA AEROSOL BLANCO»: se junta sin repetir la palabra compartida.
  const palabras = g.split(" ");
  const primera = normalizarTexto(item.split(" ")[0] ?? "");
  const corte = palabras.findIndex((w) => primera.length >= 4 && normalizarTexto(w) === primera);
  return corte >= 0 ? [...palabras.slice(0, corte), item].join(" ") : `${g} ${item}`;
}

function columna(i:number):string{return (i>25?columna(Math.floor(i/26)-1):"")+String.fromCharCode(65+i%26)}
function tipoPorGrupo(base: "accesorio" | "insumo", nombre: string): TipoMaterialExcel {
  return base === "insumo" && /pintura|aerosol blanco|aerosol negro/i.test(nombre) ? "pintura" : base;
}

/** Hojas de conteo diario: una fila de encabezado con las fechas, el ítem en una columna y el grupo en la de su izquierda. */
function leerConteoDiario(hoja: Hoja, base: "accesorio" | "insumo", items: ItemExcel[], avisos: string[]) {
  const filas = hoja.data;
  const cab = filas.findIndex((f) => f.filter(esFecha).length >= 2 && f.some((c) => /^(item|accesorio)/.test(normalizarTexto(texto(c)))));
  if (cab < 0) { avisos.push(`Hoja «${hoja.sheet}»: no encontré la fila de fechas, se omitió`); return; }
  const encabezado = filas[cab]!;
  const colItem = encabezado.findIndex((c) => /^(item|accesorio)/.test(normalizarTexto(texto(c))));
  const colFechas = encabezado.map((c, i) => (esFecha(c) ? i : -1)).filter((i) => i >= 0);

  // Último día en que alguien anotó un número: es el «hoy» de esta hoja.
  const cuerpo = filas.slice(cab + 1);
  const ultimaCol = [...colFechas].reverse().find((c) => cuerpo.some((f) => numero(f[c]) !== null));
  if (ultimaCol === undefined) { avisos.push(`Hoja «${hoja.sheet}»: no tiene cantidades`); return; }

  let grupo = "";
  cuerpo.forEach((f, i) => {
    const item = texto(f[colItem]);
    const g = colItem > 0 ? texto(f[colItem - 1]) : "";
    if (g !== "") grupo = g;
    if (item === "") return;
    // Último número hasta ese día (los días con «FERIADO» o vacíos no cuentan).
    let col = -1;
    for (const c of colFechas) { if (c > ultimaCol) break; if (numero(f[c]) !== null) col = c; }
    const fila = cab + 2 + i;
    const nombre = nombreCompleto(grupo, item);
    if (col < 0) { avisos.push(`Hoja «${hoja.sheet}», fila ${fila}: «${nombre}» no tiene cantidades, se omitió`); return; }
    items.push({
      hoja: hoja.sheet, fila, nombre, color: null, cantidad: numero(f[col])!, unidad: /^par\b/i.test(item) ? "par" : unidadDe(`${grupo} ${item}`),
      cell:columna(col)+fila,serie:colFechas.filter(j=>numero(f[j])!==null).map(j=>[(encabezado[j] as Date).toISOString().slice(0,10),f[j],columna(j)+fila]),
      tipo: tipoPorGrupo(base, `${grupo} ${item}`), fecha: encabezado[col] as Date,
    });
  });
}

/** Vidrios por medida y tipo (transparente, pavonado, laminado): un material por medida, con el tipo como color. También el acrílico («16 un»). */
function leerVidrios(hoja: Hoja, items: ItemExcel[], avisos: string[]) {
  const filas = hoja.data;
  const cab = filas.findIndex((f) => f.some((c) => ["transparente", "pavonado", "laminado"].includes(normalizarTexto(texto(c)))));
  if (cab < 0) { avisos.push(`Hoja «${hoja.sheet}»: no encontré las columnas de tipo de vidrio, se omitió`); return; }
  const tipos = filas[cab]!.map((c, i) => ({ i, t: normalizarTexto(texto(c)) })).filter((x) => ["transparente", "pavonado", "laminado"].includes(x.t));
  const fecha = filas.flat().find(esFecha) ?? null;
  filas.slice(cab + 1).forEach((f, i) => {
    const fila = cab + 2 + i;
    const textos = f.map(texto).filter((t) => t !== "");
    const medida = textos.find((t) => /^\d+([.,]\d+)?\s*x\s*\d+([.,]\d+)?$/i.test(t));
    const espesor = textos.find((t) => /^\d+([.,]\d+)?\s*mm$/i.test(t)) ?? "";
    if (medida) {
      for (const { i: col, t } of tipos) {
        const n = numero(f[col]);
        if (n === null) continue;
        items.push({ hoja: hoja.sheet, fila, nombre: `VIDRIO ${espesor} ${medida}`.replace(/\s+/g, " ").trim(), color: capitalizar(t), cantidad: n, unidad: "unidad", tipo: "vidrio", fecha });
      }
      return;
    }
    const unidades = textos.map((t) => /^(\d+)\s*un/i.exec(t)).find((m) => m !== null);
    const nombre = textos.find((t) => /[a-z]/i.test(t) && !/^\d/.test(t) && !/^\d+\s*mm$/i.test(t) && !/^\d+\s*un/i.test(t));
    if (unidades && nombre && normalizarTexto(nombre) !== "medidas" && normalizarTexto(nombre) !== "vidrios") {
      items.push({ hoja: hoja.sheet, fila, nombre: `${nombre} ${espesor}`.trim(), color: null, cantidad: Number(unidades[1]), unidad: "unidad", tipo: "acrilico", fecha });
    }
  });
}

/** Perfiles: columnas «metros | un» con los retazos que hay; el stock es el total de metros (largo × cantidad de cada retazo). */
function leerPerfiles(hoja: Hoja, items: ItemExcel[], avisos: string[]) {
  const filas = hoja.data;
  const cabeceras = filas.map((f, i) => ({ f, i })).filter(({ f }) => f.some((c) => normalizarTexto(texto(c)) === "metros"));
  if (cabeceras.length === 0) { avisos.push(`Hoja «${hoja.sheet}»: no encontré columnas de metros, se omitió`); return; }
  cabeceras.forEach(({ f, i }, k) => {
    const fin = cabeceras[k + 1]?.i ?? filas.length;
    f.forEach((c, col) => {
      if (normalizarTexto(texto(c)) !== "metros") return;
      const nombre = texto(f[col - 1]);
      if (nombre === "") return;
      let total = 0; const retazos: string[] = []; const piezas=[];
      for (const fila of filas.slice(i + 1, fin)) {
        const m = numero(fila[col]);
        if (m === null) continue;
        const u = numero(fila[col + 1]) ?? 1;
        piezas.push({l:Math.round(m*1000),n:u,w:0})
        total += m * u;
        retazos.push(u === 1 ? `${m} m` : `${u} × ${m} m`);
      }
      if (retazos.length === 0) return;
      items.push({
        hoja: hoja.sheet, fila: i + 1, nombre, color: null, piezas, cantidad: Math.round(total*1000)/1000, unidad: "m",
        tipo: /^tubo/i.test(nombre) ? "tubo" : "perfil", fecha: null, detalle: `Suma de ${retazos.length} ${retazos.length === 1 ? "retazo" : "retazos"}: ${retazos.join(", ")}`,
      });
    });
  });
}

export function leerExcelAlmacen(hojas: Hoja[]): LecturaExcel {
  const items: ItemExcel[] = [], avisos: string[] = [], hojasOmitidas: string[] = [];
  for (const hoja of hojas) {
    const n = normalizarTexto(hoja.sheet);
    if(n.includes("melamina")){
    const h=hoja.data.findIndex(f=>f.some(c=>/^planchas/i.test(texto(c))))
    if(h<0){avisos.push("Melamina · usa la plantilla de planchas");continue}
    hoja.data.slice(h+1).forEach((r,i)=>{
    const [fecha,material,e,color,w,l,q]=r
    if(q==null)return
    if(!esFecha(fecha)||!texto(color)||![e,w,l].every(n=>typeof n==='number'&&n>0)||!Number.isInteger(q)||q<0){avisos.push("Melamina · fila "+(i+h+2)+" incompleta o inválida");return}
    items.push({hoja:hoja.sheet,fila:i+h+2,nombre:'Melamina '+e+' mm · '+w+' × '+l+' mm',cantidad:q,color:texto(color),tipo:'melamina',unidad:'plancha',fecha})
    })
    }
    else if (n.includes("accesorio")) leerConteoDiario(hoja, "accesorio", items, avisos);
    else if (n.includes("insumo")) leerConteoDiario(hoja, "insumo", items, avisos);
    else if (n.includes("vidrio")) leerVidrios(hoja, items, avisos);
    else if (n.includes("tubo") || n.includes("perfil") || n.includes("alumn") || n.includes("alumin")) leerPerfiles(hoja, items, avisos);
    else hojasOmitidas.push(hoja.sheet);
  }
  // Un mismo material y color dos veces: se queda el primero y se avisa.
  const vistos = new Set<string>();
  const sinRepetidos = items.filter((it) => {
    const clave = `${normalizarTexto(it.nombre)}|${normalizarTexto(it.color ?? "")}`;
    if (vistos.has(clave)) { avisos.push(`«${it.nombre}» aparece dos veces (hoja «${it.hoja}», fila ${it.fila}): se usó la primera`); return false; }
    vistos.add(clave);
    return true;
  });
  return { items: sinRepetidos, avisos, hojasOmitidas };
}

export interface MaterialExistente { id: string; nombre: string; stock: { color: string | null; cantidad: number }[] }
export type AccionExcel = "crea" | "actualiza" | "sin_cambio";
export interface FilaExcel {
  hoja: string; fila: number; material: string; color: string | null; unidad: string; tipo: TipoMaterialExcel; cantidad: number;
  /** Stock que hay hoy en la plataforma (null = no hay registro). */
  antes: number | null; accion: AccionExcel; materialId: string | null; materialNuevo: boolean; fecha: string | null; serie?:unknown[];cell?:string;detalle?: string; piezas?: {l:number;n:number;w:number}[];
}

/** Compara lo que trae el Excel con la plataforma: material nuevo (se crea con su stock), stock distinto (se reemplaza) o igual. */
import {identity} from './quality83'
export function compararConPlataforma(items: ItemExcel[], existentes: MaterialExistente[]): FilaExcel[] {
  const porNombre = new Map(existentes.map((m) => [identity(m.nombre), m]));
  const nuevosVistos = new Set<string>();
  return items.map((it) => {
    const clave = identity(it.nombre);
    const m = porNombre.get(clave);
    const antes = m ? m.stock.find((s) => normalizarTexto(s.color ?? "") === normalizarTexto(it.color ?? ""))?.cantidad ?? null : null;
    const primeraDelNuevo = !m && !nuevosVistos.has(clave);
    if (!m) nuevosVistos.add(clave);
    return {
      hoja: it.hoja, fila: it.fila, material: m?.nombre ?? it.nombre, color: it.color, unidad: it.unidad, tipo: it.tipo, cantidad: it.cantidad,
      antes, materialId: m?.id ?? null, materialNuevo: primeraDelNuevo, fecha: it.fecha ? it.fecha.toISOString().slice(0, 10) : null, detalle: it.detalle,piezas:it.piezas,serie:it.serie,cell:it.cell,
      accion: !m ? "crea" : antes === it.cantidad ? "sin_cambio" : "actualiza",
    };
  });
}
