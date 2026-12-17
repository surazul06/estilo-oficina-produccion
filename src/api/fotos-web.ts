/** Fotos de internet para los materiales: se buscan en Openverse (imágenes con licencia abierta, sin clave) y Almacén elige una. */
export interface OpcionFoto { url: string; titulo: string; fuente: string }
export interface BuscadorFotos {
  buscar(consulta: string): Promise<OpcionFoto[]>;
  descargar(url: string): Promise<Uint8Array>;
}

const PREFIJO = "https://api.openverse.org/v1/images/";
export const TAMANO_MAXIMO_FOTO = 5 * 1024 * 1024;
const UA = { "user-agent": "estilo-oficina-produccion" };

/** Solo se descargan las miniaturas que dio Openverse: la API nunca visita una dirección que mande el navegador. */
export const urlDeFotoValida = (u: string) => u.startsWith(PREFIJO) && !u.includes("..") && !u.includes("@");

/** Tipo y extensión según los primeros bytes (JPEG, PNG o WebP); null si no es una imagen permitida. */
export function tipoDeImagen(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

export function buscadorOpenverse(): BuscadorFotos {
  return {
    async buscar(consulta) {
      const r = await fetch(`${PREFIJO}?${new URLSearchParams({ q: consulta, page_size: "8", mature: "false" })}`, { headers: UA, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`Openverse respondió ${r.status}`);
      const d = (await r.json()) as { results?: { thumbnail?: string; title?: string; source?: string }[] };
      return (d.results ?? [])
        .filter((x): x is { thumbnail: string; title?: string; source?: string } => typeof x.thumbnail === "string" && urlDeFotoValida(x.thumbnail))
        .slice(0, 8)
        .map((x) => ({ url: x.thumbnail, titulo: x.title ?? "", fuente: x.source ?? "" }));
    },
    async descargar(url) {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`No se pudo descargar (${r.status})`);
      const b = new Uint8Array(await r.arrayBuffer());
      if (b.length > TAMANO_MAXIMO_FOTO) throw new Error("La imagen es demasiado grande");
      return b;
    },
  };
}
