export function resumenWhatsApp(a: {
  proyecto: string;
  itemsAprobados: number;
  itemsTotal: number;
  faltantes: string[];
  /** Materiales sin stock cargado o con stock viejo: no se puede decir que no falten. */
  sinDatoStock?: string[];
  /** Materiales cuyo optimizado quedó viejo o dudoso. */
  optimizadosPorRevisar?: string[];
}): string {
  const sinDato = a.sinDatoStock ?? [];
  const revisar = a.optimizadosPorRevisar ?? [];
  const lista = (titulo: string, filas: string[]) => `${titulo}\n${filas.map((f) => `- ${f}`).join("\n")}`;
  return [
    `Proyecto ${a.proyecto}`,
    `Ítems aprobados: ${a.itemsAprobados} de ${a.itemsTotal}`,
    a.faltantes.length > 0 ? lista("Faltan materiales:", a.faltantes) : sinDato.length === 0 && revisar.length === 0 ? "Sin faltantes de materiales" : "Ningún faltante confirmado",
    ...(sinDato.length > 0 ? [lista("Sin stock al día (confirmar con Almacén):", sinDato)] : []),
    ...(revisar.length > 0 ? [lista("Revisar el optimizado de:", revisar)] : []),
  ].join("\n");
}

export const enlaceWhatsApp = (texto: string): string => `https://wa.me/?text=${encodeURIComponent(texto)}`;
