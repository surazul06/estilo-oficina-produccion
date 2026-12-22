import { randomUUID } from "node:crypto";
import { link, lstat, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { del, get, head, put } from "@vercel/blob";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type { Db } from "../db/cliente";
import { archivo } from "../db/schema";
import { ErrorDominio } from "../domain/errores";
import { requiereSesion } from "./auth-middleware";
import type { VariablesApp } from "./tipos";

export const EXTENSION_POR_TIPO = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
export const TIPOS_PERMITIDOS = Object.keys(EXTENSION_POR_TIPO);
export const TAMANO_MAXIMO = 25 * 1024 * 1024;
const empieza = (b: Uint8Array, ...bytes: number[]) => bytes.every((x, i) => b[i] === x);
/** El contenido debe ser realmente del tipo que dice la clave (PDF, JPEG, PNG o WebP). */
export function contenidoCoincide(clave: string, b: Uint8Array): boolean {
  if (clave.endsWith(".pdf")) return empieza(b, 0x25, 0x50, 0x44, 0x46, 0x2d);
  if (clave.endsWith(".jpg")) return empieza(b, 0xff, 0xd8, 0xff);
  if (clave.endsWith(".png")) return empieza(b, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (clave.endsWith(".webp")) return empieza(b, 0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  return false;
}
const CLAVE_VALIDA = /^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/;

/** Cómo sube el navegador un archivo: a una URL (PUT/POST) o con el cliente de Vercel Blob. */
export type DestinoSubida = { url: string; metodo: "PUT" | "POST" } | { modo: "blob"; pathname: string; acceso?: "private" };

export interface AlmacenArchivos {
  /** Dónde sube el navegador el archivo directamente (sin pasar por la API). */
  urlSubida(clave: string, tipo: string): Promise<DestinoSubida>;
  /** `urlGuardada` es la dirección que el almacén entregó al terminar la subida (solo Blob). */
  urlLectura(clave: string, urlGuardada?: string | null): Promise<string>;
  /** Solo Blob: rutas que entregan el token de subida directa, montadas en /api/archivos/blob. */
  rutasBlob?: Hono<{ Variables: VariablesApp }>;
  /** Solo Blob: ¿esta URL es de verdad el archivo `clave` en el almacén? */
  urlValida?(clave: string, url: string): boolean;
  /** Solo Blob: ¿el archivo existe de verdad en este almacén y es del tipo reservado? (evita confirmar URLs ajenas o de subidas que no ocurrieron). */
  existe?(url: string, tipo: string): Promise<boolean>;
  /** Guarda bytes que la API ya tiene (por ejemplo una foto elegida de internet). Devuelve la dirección si el almacén la usa (Blob), o null. */
  guardar?(clave: string, bytes: Uint8Array, tipo: string): Promise<string | null>;
  /** Borra el archivo del almacén (al eliminar un proyecto). Si no se puede, no falla: solo queda el archivo suelto en el almacén. */
  borrar?(clave: string, url: string | null): Promise<void>;
  /** Solo el almacenamiento local: rutas que reciben y sirven los bytes, montadas en /api/archivos/local. */
  rutasLocales?: Hono<{ Variables: VariablesApp }>;
}

export function almacenFalso(): AlmacenArchivos {
  return {
    urlSubida: async (clave) => ({ url: `https://almacen.falso/subida/${clave}`, metodo: "PUT" }),
    urlLectura: async (clave) => `https://almacen.falso/${clave}`,
    guardar: async () => null,
  };
}

/** Disco local, solo para desarrollo. En producción va un almacén en la nube (tarea 17). */
export function almacenLocal(dir: string): AlmacenArchivos {
  const rutas = new Hono<{ Variables: VariablesApp }>();
  const claveDe = (c: { req: { param: (n: string) => string } }) => {
    const clave = c.req.param("clave");
    if (!CLAVE_VALIDA.test(clave)) throw new ErrorDominio("Clave de archivo no válida");
    return clave;
  };

  rutas.put("/:clave", requiereSesion, async (c) => {
    const clave = claveDe(c);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.length > TAMANO_MAXIMO) return c.json({ error: "El archivo es demasiado grande" }, 413);
    if (!contenidoCoincide(clave, bytes)) return c.json({ error: "El contenido del archivo no coincide con su tipo" }, 400);
    await mkdir(dir, { recursive: true });
    // Se escribe completo en un temporal y luego se enlaza con su nombre: nadie lee ni respalda un archivo a medias, y `link` falla si la
    // clave ya existe, así que una clave usada nunca se sobrescribe.
    const temporal = join(dir, `.tmp-${randomUUID()}`);
    try {
      await writeFile(temporal, bytes, { flag: "wx" });
      await link(temporal, join(dir, clave));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") return c.json({ error: "Ese archivo ya fue subido" }, 409);
      throw e;
    } finally {
      await unlink(temporal).catch(() => {});
    }
    return c.json({ ok: true });
  });

  rutas.get("/:clave", requiereSesion, async (c) => {
    const clave = claveDe(c);
    const ruta = join(dir, clave);
    const noEncontrado = () => new ErrorDominio("Archivo no encontrado", "no_encontrado");
    // Solo archivos de verdad: un enlace simbólico puesto en la carpeta no sirve para leer lo que hay fuera de ella.
    if (!(await lstat(ruta).catch(() => null))?.isFile()) throw noEncontrado();
    const bytes = await readFile(ruta).catch(() => { throw noEncontrado(); });
    const tipo = Object.entries(EXTENSION_POR_TIPO).find(([, ext]) => clave.endsWith(`.${ext}`))![0];
    return new Response(bytes, { headers: { "content-type": tipo } });
  });

  return {
    urlSubida: async (clave) => ({ url: `/api/archivos/local/${clave}`, metodo: "PUT" }),
    urlLectura: async (clave) => `/api/archivos/local/${clave}`,
    rutasLocales: rutas,
    guardar: async (clave, bytes) => {
      if (!CLAVE_VALIDA.test(clave)) throw new ErrorDominio("Clave de archivo no válida");
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, clave), bytes, { flag: "wx" });
      return null;
    },
    borrar: async (clave) => { if (CLAVE_VALIDA.test(clave)) await unlink(join(dir, clave)).catch(() => {}); },
  };
}

export interface OpcionesBlob {
  privado?: boolean;
  leerPrivado?: (clave: string) => Promise<ReadableStream<Uint8Array> | null>;
  token: string;
  /** Solo para pruebas: reemplaza a `handleUpload` de Vercel Blob. */
  manejador?: typeof handleUpload;
  /** Solo para pruebas: reemplaza la consulta a Vercel Blob (`head`). Devuelve null si el archivo no existe en este almacén. */
  verificar?: (url: string) => Promise<{ contentType: string } | null>;
}

/**
 * Archivos en Vercel Blob. El navegador sube directo a Blob (no hay límite de 4,5 MB de las funciones):
 * la API solo reserva el nombre, entrega un token acotado a ese archivo y luego guarda su dirección.
 */
export function almacenBlob(db: Db, opciones: OpcionesBlob): AlmacenArchivos {
  const manejar = opciones.manejador ?? handleUpload;
  // `head` con el token de este almacén: una dirección de otro almacén o de algo que nunca se subió no se encuentra.
  const consultar = opciones.verificar ?? (async (url: string) => { try { return await head(url, { token: opciones.token }); } catch { return null; } });
  const rutas = new Hono<{ Variables: VariablesApp }>();

  const privada = (clave: string, url: string) => {
    try {
      const u = new URL(url);
      return CLAVE_VALIDA.test(clave) && u.protocol === "https:" && /^[a-z0-9-]+\.private\.blob\.vercel-storage\.com$/i.test(u.hostname)
        && !u.username && !u.password && !u.port && !u.search && !u.hash && u.pathname === "/" + clave;
    } catch { return false; }
  };
  if (opciones.privado) {
    const leer = opciones.leerPrivado ?? (async (clave: string) => {
      const r = await get(clave, { access: "private", token: opciones.token });
      return r?.statusCode === 200 ? r.stream : null;
    });
    rutas.get("/privado/:clave", requiereSesion, async (c) => {
      if (c.get("usuario")!.id === "visor") return c.json({ error: "Inicia sesión para consultar adjuntos" }, 401);
      const clave = c.req.param("clave");
      if (!CLAVE_VALIDA.test(clave)) return c.notFound();
      const [fila] = await db.select().from(archivo).where(eq(archivo.clave, clave));
      if (!fila?.url || !privada(clave, fila.url) || !TIPOS_PERMITIDOS.includes(fila.tipo)) return c.notFound();
      const stream = await leer(clave);
      if (!stream) return c.notFound();
      return new Response(stream, { headers: {
        "Content-Type": fila.tipo, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline", "Cross-Origin-Resource-Policy": "same-origin",
      } });
    });
  }

  rutas.post("/", requiereSesion, async (c) => {
    const cuerpo = (await c.req.json().catch(() => null)) as { type?: unknown } | null;
    if (!cuerpo || typeof cuerpo.type !== "string") throw new ErrorDominio("Pedido de subida no válido");
    const r = await manejar({
      token: opciones.token,
      request: c.req.raw,
      body: cuerpo as HandleUploadBody,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let archivoId: unknown;
        try { archivoId = (JSON.parse(clientPayload ?? "{}") as { archivoId?: unknown }).archivoId; } catch { /* queda sin id */ }
        const [fila] = typeof archivoId === "string" ? await db.select().from(archivo).where(eq(archivo.id, archivoId)) : [];
        // El token vale solo para el archivo reservado: ese nombre, ese tipo, ese tamaño máximo, sin sobrescribir.
        if (!fila || fila.clave !== pathname) throw new ErrorDominio("Ese archivo no fue reservado para esta subida");
        return { allowedContentTypes: [fila.tipo], maximumSizeInBytes: TAMANO_MAXIMO, addRandomSuffix: false, allowOverwrite: false };
      },
    });
    return c.json(r);
  });

  return {
    urlSubida: async (clave) => ({ modo: "blob", pathname: clave, ...(opciones.privado ? { acceso: "private" as const } : {}) }),
    urlLectura: async (_clave, urlGuardada) => {
      if (!urlGuardada) throw new ErrorDominio("El archivo todavía no terminó de subirse", "conflicto");
      if (opciones.privado) {
        if (!privada(_clave, urlGuardada)) throw new ErrorDominio("Adjunto pendiente de migración privada", "conflicto");
        return "/api/archivos/blob/privado/" + _clave;
      }
      return urlGuardada;
    },
    urlValida: (clave, url) => {
      if (opciones.privado) return privada(clave, url);
      try {
        const u = new URL(url);
        return u.protocol === "https:" && u.hostname.endsWith(".blob.vercel-storage.com") && u.pathname === `/${clave}`;
      } catch { return false; }
    },
    existe: async (url, tipo) => (await consultar(url))?.contentType === tipo,
    guardar: async (clave, bytes, tipo) => (await put(clave, Buffer.from(bytes), { access: opciones.privado ? "private" : "public", token: opciones.token, contentType: tipo, addRandomSuffix: false, allowOverwrite: false })).url,
    borrar: async (_clave, url) => { if (url) await del(url, { token: opciones.token }).catch(() => {}); },
    rutasBlob: rutas,
  };
}

/** Sin almacén configurado (falta el token de Blob): todo lo demás funciona; subir archivos explica qué falta. */
export function almacenSinConfigurar(): AlmacenArchivos {
  const falta = () => { throw new ErrorDominio("Falta configurar el almacén de archivos (BLOB_READ_WRITE_TOKEN en Vercel)", "conflicto"); };
  return { urlSubida: async () => falta(), urlLectura: async () => falta() };
}
