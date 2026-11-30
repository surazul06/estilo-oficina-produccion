export function resumenWhatsApp(a: { proyecto: string; itemsAprobados: number; itemsTotal: number; faltantes: string[] }): string {
  return [
    `Proyecto ${a.proyecto}`,
    `Ítems aprobados: ${a.itemsAprobados} de ${a.itemsTotal}`,
    a.faltantes.length === 0 ? "Sin faltantes de materiales" : `Faltan materiales:\n${a.faltantes.map((f) => `- ${f}`).join("\n")}`,
  ].join("\n");
}

export const enlaceWhatsApp = (texto: string): string => `https://wa.me/?text=${encodeURIComponent(texto)}`;
