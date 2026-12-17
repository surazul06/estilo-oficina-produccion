/** IGV del Perú. Los precios de los proveedores vienen con o sin IGV; para comparar se llevan todos a «con IGV». */
export const TASA_IGV = 0.18;

export const precioConIgv = (precio: number, incluyeIgv: boolean): number => Math.round((incluyeIgv ? precio : precio * (1 + TASA_IGV)) * 10000) / 10000;

/** Índice (o null) de la cotización más barata con IGV; en empate gana la primera. Solo compara cotizaciones vigentes. */
export function masBarata(cotizaciones: { precioUnitario: number; incluyeIgv: boolean }[]): number | null {
  let mejor: number | null = null;
  cotizaciones.forEach((c, i) => {
    if (mejor === null || precioConIgv(c.precioUnitario, c.incluyeIgv) < precioConIgv(cotizaciones[mejor]!.precioUnitario, cotizaciones[mejor]!.incluyeIgv)) mejor = i;
  });
  return mejor;
}
