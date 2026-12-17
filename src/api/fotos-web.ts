/**
 * Fotos de internet para los materiales; Almacén elige una.
 * Con SERPER_API_KEY (serper.dev, resultados de Google Imágenes) se buscan fotos de productos reales;
 * sin ella se usa Openverse (imágenes con licencia abierta, sin clave), que sirve poco para productos.
 */
export interface OpcionFoto { url: string; titulo: string; fuente: string }
export interface BuscadorFotos {
  buscar(consulta: string): Promise<OpcionFoto[]>;
  descargar(url: string): Promise<Uint8Array>;
}

const PREFIJO = "https://api.openverse.org/v1/images/";
const GOOGLE_MINIATURA = /^https:\/\/encrypted-tbn[0-3]\.gstatic\.com\/images\?[A-Za-z0-9_=&%.:+-]+$/;
export const TAMANO_MAXIMO_FOTO = 5 * 1024 * 1024;
const UA = { "user-agent": "estilo-oficina-produccion" };

/** Solo se descargan las miniaturas que dio Openverse: la API nunca visita una dirección que mande el navegador. */
export const urlDeFotoValida = (u: string) => (u.startsWith(PREFIJO) && !u.includes("..") && !u.includes("@")) || GOOGLE_MINIATURA.test(u);

/** Tipo y extensión según los primeros bytes (JPEG, PNG o WebP); null si no es una imagen permitida. */
export function tipoDeImagen(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

async function descargar(url: string): Promise<Uint8Array> {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`No se pudo descargar (${r.status})`);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length > TAMANO_MAXIMO_FOTO) throw new Error("La imagen es demasiado grande");
  return b;
}

/** Serper.dev (resultados de Google Imágenes): 2.500 búsquedas gratis al crear la cuenta. Se guardan las miniaturas de Google. */
export function buscadorSerper(clave: string): BuscadorFotos {
  return {
    async buscar(consulta) {
      const r = await fetch("https://google.serper.dev/images", {
        method: "POST",
        headers: { ...UA, "x-api-key": clave, "content-type": "application/json" },
        body: JSON.stringify({ q: consulta, gl: "pe", hl: "es", num: 8 }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) {
        const e = (await r.json().catch(() => null)) as { message?: string } | null;
        throw new Error(`Serper respondió ${r.status}${e?.message ? `: ${e.message}`.slice(0, 220) : ""}`);
      }
      const d = (await r.json()) as { images?: { title?: string; thumbnailUrl?: string; domain?: string; source?: string }[] };
      return (d.images ?? [])
        .map((x) => ({ url: x.thumbnailUrl ?? "", titulo: x.title ?? "", fuente: x.domain ?? x.source ?? "" }))
        .filter((x) => urlDeFotoValida(x.url))
        .slice(0, 8);
    },
    descargar,
  };
}

/** Serper si hay SERPER_API_KEY; si no, Openverse. */
export function buscadorDeEntorno(env: Record<string, string | undefined>): BuscadorFotos {
  return env.SERPER_API_KEY ? buscadorSerper(env.SERPER_API_KEY) : buscadorOpenverse();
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
    descargar,
  };
}
