/**
 * Fotos de internet para los materiales; Almacén elige una.
 * Con GOOGLE_CSE_KEY y GOOGLE_CSE_CX (Google Programmable Search) se buscan fotos de productos reales;
 * sin ellas se usa Openverse (imágenes con licencia abierta, sin clave), que sirve poco para productos.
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

/** Google Programmable Search (búsqueda de imágenes): 100 consultas al día gratis. Se guardan las miniaturas de Google. */
export function buscadorGoogle(clave: string, cx: string): BuscadorFotos {
  return {
    async buscar(consulta) {
      const r = await fetch(`https://www.googleapis.com/customsearch/v1?${new URLSearchParams({ key: clave, cx, q: consulta, searchType: "image", num: "8", safe: "active", gl: "pe", hl: "es" })}`, { headers: UA, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) {
        const e = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(`Google respondió ${r.status}${e?.error?.message ? `: ${e.error.message}`.slice(0, 220) : ""}`);
      }
      const d = (await r.json()) as { items?: { title?: string; displayLink?: string; image?: { thumbnailLink?: string } }[] };
      return (d.items ?? [])
        .map((x) => ({ url: x.image?.thumbnailLink ?? "", titulo: x.title ?? "", fuente: x.displayLink ?? "" }))
        .filter((x) => urlDeFotoValida(x.url));
    },
    descargar,
  };
}

/** Google si hay clave y buscador configurados; si no, Openverse. */
export function buscadorDeEntorno(env: Record<string, string | undefined>): BuscadorFotos {
  return env.GOOGLE_CSE_KEY && env.GOOGLE_CSE_CX ? buscadorGoogle(env.GOOGLE_CSE_KEY, env.GOOGLE_CSE_CX) : buscadorOpenverse();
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
