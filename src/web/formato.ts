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
export const ETIQUETA_AREA = { melamina: "Melamina", metal: "Metal", tercero: "Terceros" } as const;
export const ETIQUETA_NORMA = { minedu_ebr: "MINEDU (EBR)", expediente: "Expediente del cliente" } as const;
