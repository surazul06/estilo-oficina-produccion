import { TOLERANCIA } from "./pedidos";
import type { EstadoItem, RolSesion } from "./tipos";

export interface HechosProyecto {
  id: string;
  nombre: string;
  codigoOp: string | null;
  /** Días hasta la fecha de entrega comprometida (negativo si ya pasó); null si no hay fecha. */
  diasRestantes: number | null;
  /** Salieron todas las unidades del proyecto. */
  despachoCompleto: boolean;
  materialesConFaltante: number;
  materialesSinDatoStock: number;
  items: { id: string; estado: EstadoItem; porcentaje: number; cantidad: number; despachadas: number }[];
}
/**
 * Un pedido de materiales con las cantidades de cada línea (unidad de compra; recibido sin anuladas); sin proyecto es de reposición y va bajo «Stock».
 * `proyectoActivo` es false si su proyecto está archivado: lo ya comprado aún llega, pero ya no hay que comprar ni esperar la compra.
 */
export interface HechosPedido {
  id: string; proyectoId: string | null; proyecto: string | null; proyectoActivo: boolean; rolSolicitante: RolSesion;
  lineas: { pedido: number; comprado: number; recibido: number }[];
}
export type TipoPendiente = "revisar" | "corregir" | "liberar" | "entrega" | "producir" | "materiales" | "despachar" | "comprar" | "recibir" | "pedido";
/** `proyectoId` es null en el grupo «Stock» (pedidos de reposición); `pedidoId` solo está en los pendientes de pedidos. */
export interface Pendiente { clave: string; proyectoId: string | null; proyecto: string; tipo: TipoPendiente; texto: string; severidad: "error" | "aviso" | "info"; pedidoId?: string }

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const DIAS_AVISO = 3;
const ORDEN = { error: 0, aviso: 1, info: 2 } as const;

/**
 * Qué tiene pendiente cada rol: lo que le toca hacer ahora, por proyecto. Gerencia, administrador y visor ven todo.
 * No hay notificaciones por correo ni push: es una lista que se mira, ordenada de lo más urgente a lo menos.
 */
export function pendientesDe(rol: RolSesion, proyectos: HechosProyecto[], config: { liberacionActiva: boolean }, pedidos: HechosPedido[] = []): Pendiente[] {
  const todo = rol === "gerencia" || rol === "admin" || rol === "visor";
  const ve = (...roles: RolSesion[]) => todo || roles.includes(rol);
  const salida: Pendiente[] = [];

  for (const p of proyectos) {
    const agregar = (tipo: TipoPendiente, texto: string, severidad: Pendiente["severidad"]) =>
      salida.push({ clave: `${p.id}:${tipo}:${salida.length}`, proyectoId: p.id, proyecto: p.nombre, tipo, texto, severidad });
    const cuantos = (f: (i: HechosProyecto["items"][number]) => boolean) => p.items.filter(f).length;
    const visibleParaPlanta = (i: HechosProyecto["items"][number]) => (config.liberacionActiva ? i.estado === "liberado" : i.estado === "aprobado_tecnico" || i.estado === "liberado");

    if (ve("diseno")) {
      const n = cuantos((i) => i.estado === "por_revisar");
      if (n > 0) agregar("revisar", `${plural(n, "ítem", "ítems")} por revisar`, "aviso");
    }
    if (ve("ventas")) {
      const n = cuantos((i) => i.estado === "observado");
      if (n > 0) agregar("corregir", `${plural(n, "ítem observado", "ítems observados")}: corregir y volver a enviar`, "aviso");
    }
    if (ve("coordinacion")) {
      if (config.liberacionActiva) {
        const n = cuantos((i) => i.estado === "aprobado_tecnico");
        if (n > 0) agregar("liberar", `${plural(n, "ítem aprobado espera", "ítems aprobados esperan")} su liberación`, "aviso");
      }
      if (!p.despachoCompleto && p.diasRestantes !== null) {
        if (p.diasRestantes < 0) agregar("entrega", `Entrega vencida hace ${plural(-p.diasRestantes, "día", "días")}`, "error");
        else if (p.diasRestantes <= DIAS_AVISO) agregar("entrega", p.diasRestantes === 0 ? "Entrega hoy" : `Entrega en ${plural(p.diasRestantes, "día", "días")}`, "aviso");
      }
    }
    if (ve("planta")) {
      const sinEmpezar = cuantos((i) => visibleParaPlanta(i) && i.porcentaje === 0);
      const enProduccion = cuantos((i) => visibleParaPlanta(i) && i.porcentaje > 0 && i.porcentaje < 100);
      if (sinEmpezar > 0) agregar("producir", `${plural(sinEmpezar, "ítem aprobado", "ítems aprobados")} sin empezar`, "info");
      if (enProduccion > 0) agregar("producir", `${plural(enProduccion, "ítem", "ítems")} en producción`, "info");
    }
    if (ve("almacen")) {
      if (p.materialesConFaltante > 0) agregar("materiales", `Faltan ${plural(p.materialesConFaltante, "material", "materiales")}`, "error");
      if (p.materialesSinDatoStock > 0) agregar("materiales", `Confirmar el stock de ${plural(p.materialesSinDatoStock, "material", "materiales")}`, "aviso");
      const porDespachar = cuantos((i) => i.porcentaje >= 100 && i.despachadas < i.cantidad);
      if (porDespachar > 0) agregar("despachar", `${plural(porDespachar, "ítem terminado", "ítems terminados")} por despachar`, "aviso");
    }
  }
  for (const ped of pedidos) {
    const agregar = (tipo: TipoPendiente, texto: string, severidad: Pendiente["severidad"]) =>
      salida.push({ clave: `pedido:${ped.id}:${tipo}`, proyectoId: ped.proyectoId, proyecto: ped.proyecto ?? "Stock", tipo, texto, severidad, pedidoId: ped.id });
    const cuantas = (f: (l: HechosPedido["lineas"][number]) => boolean) => ped.lineas.filter(f).length;
    if (ve("compras") && ped.proyectoActivo) {
      const n = cuantas((l) => l.pedido - l.comprado > TOLERANCIA);
      if (n > 0) agregar("comprar", `${plural(n, "línea", "líneas")} por comprar`, "aviso");
    }
    if (ve("almacen")) {
      const n = cuantas((l) => l.comprado - l.recibido > TOLERANCIA);
      if (n > 0) agregar("recibir", `${plural(n, "línea", "líneas")} por recibir`, "aviso");
    }
    if ((rol === "planta" || rol === "almacen") && ped.rolSolicitante === rol && ped.proyectoActivo && ped.lineas.length > 0 && cuantas((l) => l.comprado <= TOLERANCIA) === ped.lineas.length) {
      agregar("pedido", "Tu pedido espera ser atendido por Compras", "info");
    }
  }
  // Un mismo tipo de aviso repetido (por ejemplo las dos líneas de «producir») conserva su orden de aparición.
  return salida.map((p, i) => ({ p, i })).sort((a, b) => ORDEN[a.p.severidad] - ORDEN[b.p.severidad] || a.i - b.i).map((x) => x.p);
}
