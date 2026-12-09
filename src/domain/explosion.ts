import { ErrorDominio } from "./errores";
import { normalizarTexto } from "./texto";
import type { Area, ClaveColor, EstadoItem } from "./tipos";

export interface MaterialCalculo { id: string; nombre: string; factorConversion: number; merma: number }
export interface StockRegistrado { materialId: string; color: string | null; cantidad: number; actualizadoEn: Date }
export interface ComponenteModelo {
  materialId: string | null;
  origen: Area;
  /** Consumo por unidad del ítem, en la unidad de consumo del material (m², m, kg o unidades). */
  consumoPorUnidad: number | null;
  claveColor: ClaveColor | null;
  descripcion: string;
  /** Piezas de este componente por unidad del ítem. */
  cantidadPorUnidad: number;
  largoMm: number | null;
  anchoMm: number | null;
}
export interface ItemCalculo {
  itemId: string;
  estado: EstadoItem;
  cantidad: number;
  colores: Partial<Record<ClaveColor, string>>;
  componentes: ComponenteModelo[];
}
export interface OptimizadoRegistrado {
  materialId: string;
  color: string | null;
  cantidad: number;
  /** true si después de registrarlo cambió qué ítems o versiones están aprobados: ya no se puede fiar de él. */
  desactualizado?: boolean;
}
export interface LineaRequerimiento {
  materialId: string;
  color: string | null;
  estimado: number;
  optimizado: number | null;
  requerido: number;
  origenDato: "estimado" | "optimizado";
  /** Hay un optimizado registrado pero quedó viejo; por eso manda la estimación. */
  optimizadoDesactualizado: boolean;
  stock: number | null;
  /** Lo que otros proyectos activos ya necesitan de este mismo material y color. */
  comprometidoOtros: number;
  /** Stock menos lo comprometido en otros proyectos (nunca menos de 0); null si no hay stock registrado. */
  disponible: number | null;
  /** Lo que falta para ESTE proyecto contra el stock disponible; null si no hay stock registrado. */
  faltante: number | null;
  /** true si no hay registro de stock o su fecha supera la vigencia. */
  stockDesactualizado: boolean;
}
export interface PedidoTercero { itemId: string; descripcion: string; cantidad: number }
export interface LineaArea { itemId: string; materialId: string | null; descripcion: string; cantidadTotal: number }
/** Pieza aprobada de un material sin consumo cargado y sin optimizado vigente: el requerimiento no la cuenta. */
export interface PiezaSinConsumo { itemId: string; materialId: string; descripcion: string }
export interface ResultadoExplosion { lineas: LineaRequerimiento[]; pedidosTerceros: PedidoTercero[]; sinConsumo: PiezaSinConsumo[] }

const DIA_MS = 24 * 60 * 60 * 1000;
// Los colores se escriben a mano en tres lugares (ítem, optimizado, stock): "Negro", "negro" y "NEGRO" son el mismo.
const colorClave = (color: string | null) => normalizarTexto(color ?? "");
const clave = (materialId: string, color: string | null) => `${materialId}\u0000${colorClave(color)}`;
const entra = (i: ItemCalculo) => i.estado === "aprobado_tecnico" || i.estado === "liberado";
const colorDe = (i: ItemCalculo, c: ComponenteModelo) => (c.claveColor ? i.colores[c.claveColor] ?? null : null);

function validarItems(items: ItemCalculo[]): void {
  for (const i of items) {
    if (!Number.isInteger(i.cantidad) || i.cantidad <= 0) {
      throw new ErrorDominio(`La cantidad del ítem ${i.itemId} debe ser un entero mayor que 0`);
    }
  }
}

export function explotarMateriales(a: {
  items: ItemCalculo[];
  materiales: MaterialCalculo[];
  optimizados: OptimizadoRegistrado[];
  stocks: StockRegistrado[];
  ahora: Date;
  diasStockVigente?: number;
  /** Lo que necesitan los demás proyectos activos, por material y color: ese stock ya tiene dueño. */
  comprometido?: { materialId: string; color: string | null; cantidad: number }[];
}): ResultadoExplosion {
  validarItems(a.items);
  for (const m of a.materiales) {
    if (!(m.factorConversion > 0)) throw new ErrorDominio(`El factor de conversión de ${m.nombre} debe ser mayor que 0`);
    if (!(m.merma >= 0 && m.merma <= 1)) throw new ErrorDominio(`La merma de ${m.nombre} debe estar entre 0 y 1`);
  }
  const materiales = new Map(a.materiales.map((m) => [m.id, m]));
  const vigenciaMs = (a.diasStockVigente ?? 30) * DIA_MS;

  const estimados = new Map<string, { materialId: string; color: string | null; valor: number; conEstimacion: boolean }>();
  const pedidosTerceros: PedidoTercero[] = [];
  const sinConsumoTodas: (PiezaSinConsumo & { color: string | null })[] = [];

  for (const item of a.items.filter(entra)) {
    for (const c of item.componentes) {
      if (c.origen === "tercero") {
        pedidosTerceros.push({ itemId: item.itemId, descripcion: c.descripcion, cantidad: item.cantidad * (c.consumoPorUnidad ?? c.cantidadPorUnidad) });
        continue;
      }
      if (c.materialId === null) continue;
      if (c.consumoPorUnidad === null) { // sin estimación: solo cuenta el optimizado; si tampoco hay, se avisa abajo
        sinConsumoTodas.push({ itemId: item.itemId, materialId: c.materialId, descripcion: c.descripcion, color: colorDe(item, c) });
        continue;
      }
      const material = materiales.get(c.materialId);
      if (!material) throw new ErrorDominio(`Material desconocido: ${c.materialId}`);
      const color = colorDe(item, c);
      const k = clave(c.materialId, color);
      const parcial = (item.cantidad * c.consumoPorUnidad) / material.factorConversion * (1 + material.merma);
      const previo = estimados.get(k);
      estimados.set(k, { materialId: c.materialId, color: previo?.color ?? color, valor: (previo?.valor ?? 0) + parcial, conEstimacion: true });
    }
  }

  const comprometidoPorClave = new Map<string, number>();
  for (const c of a.comprometido ?? []) comprometidoPorClave.set(clave(c.materialId, c.color), (comprometidoPorClave.get(clave(c.materialId, c.color)) ?? 0) + c.cantidad);

  // Si dos registros coinciden en material y color, manda el último.
  const optimizadoPorClave = new Map(a.optimizados.map((o) => [clave(o.materialId, o.color), o]));
  const stockPorClave = new Map<string, StockRegistrado>();
  for (const s of a.stocks) {
    const k = clave(s.materialId, s.color);
    const previo = stockPorClave.get(k);
    if (!previo || s.actualizadoEn > previo.actualizadoEn) stockPorClave.set(k, s);
  }
  // Un optimizado que ninguna pieza aprobada explica (por ejemplo, barras de tubo) también cuenta.
  for (const [k, o] of optimizadoPorClave) {
    if (!estimados.has(k)) estimados.set(k, { materialId: o.materialId, color: o.color, valor: 0, conEstimacion: false });
  }

  const lineas: LineaRequerimiento[] = [...estimados.entries()].map(([k, { materialId, color, valor, conEstimacion }]) => {
    const opt = optimizadoPorClave.get(k) ?? null;
    // Un optimizado viejo no se aplica sobre una estimación: pediría de menos sin avisar.
    const aplicaOptimizado = opt !== null && (!opt.desactualizado || !conEstimacion);
    const requerido = aplicaOptimizado ? opt.cantidad : valor;
    const st = stockPorClave.get(k) ?? null;
    const comprometidoOtros = comprometidoPorClave.get(k) ?? 0;
    const disponible = st ? Math.max(0, st.cantidad - comprometidoOtros) : null;
    return {
      materialId, color,
      estimado: valor,
      optimizado: opt ? opt.cantidad : null,
      requerido,
      origenDato: aplicaOptimizado ? "optimizado" : "estimado",
      optimizadoDesactualizado: opt?.desactualizado === true,
      stock: st ? st.cantidad : null,
      comprometidoOtros,
      disponible,
      faltante: disponible === null ? null : Math.max(0, requerido - disponible),
      stockDesactualizado: st ? a.ahora.getTime() - st.actualizadoEn.getTime() > vigenciaMs : true,
    };
  });

  const sinConsumo = sinConsumoTodas
    .filter((p) => { const o = optimizadoPorClave.get(clave(p.materialId, p.color)); return !o || o.desactualizado === true; })
    .map(({ itemId, materialId, descripcion }) => ({ itemId, materialId, descripcion }));

  return { lineas, pedidosTerceros, sinConsumo };
}

export function piezasPorArea(items: ItemCalculo[], area: "melamina" | "metal"): LineaArea[] {
  validarItems(items);
  return items.filter(entra).flatMap((item) =>
    item.componentes
      .filter((c) => c.origen === area)
      .map((c) => ({ itemId: item.itemId, materialId: c.materialId, descripcion: c.descripcion, cantidadTotal: item.cantidad * c.cantidadPorUnidad })),
  );
}

/** Σ largo × ancho × piezas por unidad × cantidad del ítem, en m², solo ítems aprobados. */
export function areaPiezasM2(items: ItemCalculo[], materialId: string, color: string | null): number {
  validarItems(items);
  let total = 0;
  for (const item of items.filter(entra)) {
    for (const c of item.componentes) {
      if (c.materialId !== materialId || colorClave(colorDe(item, c)) !== colorClave(color)) continue;
      if (c.largoMm === null || c.anchoMm === null) continue;
      total += (c.largoMm * c.anchoMm * c.cantidadPorUnidad * item.cantidad) / 1_000_000;
    }
  }
  return total;
}

export function verificarOptimizado(a: {
  areaPiezasM2: number;
  areaPlanchaM2: number;
  planchas: number;
  umbralUtilizacion?: number;
}): { minimoTeorico: number; utilizacion: number; aviso: "ninguno" | "por_debajo_del_minimo" | "muy_ajustado" } {
  if (!(a.areaPlanchaM2 > 0)) throw new ErrorDominio("El área de la plancha debe ser mayor que 0");
  if (!(a.planchas > 0)) throw new ErrorDominio("El número de planchas debe ser mayor que 0");
  const minimoTeorico = Math.ceil(a.areaPiezasM2 / a.areaPlanchaM2 - 1e-9);
  const utilizacion = a.areaPiezasM2 / (a.planchas * a.areaPlanchaM2);
  const aviso = a.planchas < minimoTeorico ? "por_debajo_del_minimo" : utilizacion > (a.umbralUtilizacion ?? 0.95) ? "muy_ajustado" : "ninguno";
  return { minimoTeorico, utilizacion, aviso };
}

export interface NecesidadItem {
  materialId: string;
  color: string | null;
  estado: "hay" | "falta" | "sin_dato_stock" | "sin_calculo";
  /** Cantidad estimada de este material para ESTE ítem (en la unidad de compra); null si alguna pieza no tiene consumo cargado. */
  estimado: number | null;
  /** Faltante de TODO el proyecto para ese material y color (la línea se comparte entre ítems). */
  faltante: number | null;
  stock: number | null;
  stockDesactualizado: boolean;
}

/**
 * Para cada ítem aprobado, los materiales y accesorios que usa y su situación contra el stock.
 * "sin_calculo" = el material no tiene cantidad calculada todavía (metal sin estimación y sin optimizado de Planta).
 */
export function necesidadesPorItem(items: ItemCalculo[], lineas: LineaRequerimiento[], materiales: MaterialCalculo[] = []): Record<string, NecesidadItem[]> {
  const porMaterial = new Map(materiales.map((m) => [m.id, m]));
  const porClave = new Map(lineas.map((l) => [clave(l.materialId, l.color), l]));
  const salida: Record<string, NecesidadItem[]> = {};
  for (const item of items.filter(entra)) {
    const vistos = new Set<string>();
    // Estimado del ítem por material y color: se suma por pieza; si falta el consumo de una, no se da una cifra a medias.
    const estimados = new Map<string, number | null>();
    for (const c of item.componentes) {
      if (c.origen === "tercero" || c.materialId === null) continue;
      const k = clave(c.materialId, colorDe(item, c));
      const m = porMaterial.get(c.materialId);
      if (c.consumoPorUnidad === null || !m) { estimados.set(k, null); continue; }
      const previo = estimados.get(k);
      if (previo === null) continue;
      estimados.set(k, (previo ?? 0) + (item.cantidad * c.consumoPorUnidad) / m.factorConversion * (1 + m.merma));
    }
    salida[item.itemId] = [];
    for (const c of item.componentes) {
      if (c.origen === "tercero" || c.materialId === null) continue;
      const color = colorDe(item, c);
      const k = clave(c.materialId, color);
      if (vistos.has(k)) continue;
      vistos.add(k);
      const l = porClave.get(k);
      const base = { materialId: c.materialId, color: l?.color ?? color, estimado: estimados.get(k) ?? null };
      if (!l) salida[item.itemId]!.push({ ...base, estado: "sin_calculo", faltante: null, stock: null, stockDesactualizado: false });
      else if (l.stock === null) salida[item.itemId]!.push({ ...base, estado: "sin_dato_stock", faltante: null, stock: null, stockDesactualizado: true });
      else salida[item.itemId]!.push({ ...base, estado: (l.faltante ?? 0) > 0 ? "falta" : "hay", faltante: l.faltante, stock: l.stock, stockDesactualizado: l.stockDesactualizado });
    }
  }
  return salida;
}
