const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** Las fechas de entrega se guardan como día completo (medianoche UTC); se muestran en UTC para que no se corran un día. */
export const fechaCorta = (iso: string | null): string => {
  if (!iso) return "Sin fecha";
  const f = new Date(iso);
  return `${String(f.getUTCDate()).padStart(2, "0")} ${MESES[f.getUTCMonth()]} ${f.getUTCFullYear()}`;
};

export const aInputFecha = (iso: string | null): string => (iso ? iso.slice(0, 10) : "");

export const ETIQUETA_ESTADO_ITEM = {
  por_revisar: "Por revisar", observado: "Observado", aprobado_tecnico: "Aprobado técnico", liberado: "Liberado",
} as const;
export const ETIQUETA_ESTADO_AVANCE = { pendiente: "Pendiente", en_proceso: "En proceso", terminado: "Terminado" } as const;
export const ETIQUETA_ESTACION: Record<string, string> = { corte: "Corte", canteado: "Canteado", taladrado: "Taladrado", armado: "Armado", soldadura: "Soldadura", pintura: "Pintura", recibido: "Recibido" };
export const ETIQUETA_AREA = { melamina: "Melamina", metal: "Metal", tercero: "Terceros" } as const;
export const ETIQUETA_NORMA = { minedu_ebr: "MINEDU (EBR)", expediente: "Expediente del cliente" } as const;

import type { Tono } from "./ui";

/** Estado de producción de un ítem o proyecto según su avance. Sin aprobar no entra a producción. */
export function produccionDe(porcentaje: number | null): { texto: string; tono: Tono } {
  if (porcentaje === null) return { texto: "Sin aprobar", tono: "neutro" };
  if (porcentaje === 0) return { texto: "No iniciado", tono: "neutro" };
  if (porcentaje < 100) return { texto: "En proceso", tono: "aviso" };
  return { texto: "Terminado", tono: "ok" };
}
export const TONO_ESTADO_ITEM: Record<keyof typeof ETIQUETA_ESTADO_ITEM, Tono> = {
  por_revisar: "neutro", observado: "error", aprobado_tecnico: "ok", liberado: "ok",
};
export const TONO_AVANCE: Record<keyof typeof ETIQUETA_ESTADO_AVANCE, Tono> = { pendiente: "neutro", en_proceso: "aviso", terminado: "ok" };
/** Entrega: vencida en rojo, esta semana en amarillo. */
export function tonoEntrega(dias: number | null): Tono | undefined {
  if (dias === null) return undefined;
  return dias <= 0 ? "error" : dias <= 7 ? "aviso" : undefined;
}
export const textoDias = (d: number | null) => d === null ? "Sin fecha de entrega" : d > 0 ? `Quedan ${d} día${d === 1 ? "" : "s"}` : d === 0 ? "Es hoy" : `Vencida hace ${-d} día${d === -1 ? "" : "s"}`;
