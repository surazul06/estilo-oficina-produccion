import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Hono } from "hono";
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

export interface AlmacenArchivos {
  /** URL a la que el navegador sube el archivo directamente (sin pasar por la API). */
  urlSubida(clave: string, tipo: string): Promise<{ url: string; metodo: "PUT" | "POST" }>;
  urlLectura(clave: string): Promise<string>;
  /** Solo el almacenamiento local: rutas que reciben y sirven los bytes, montadas en /api/archivos/local. */
  rutasLocales?: Hono<{ Variables: VariablesApp }>;
}

export function almacenFalso(): AlmacenArchivos {
  return {
    urlSubida: async (clave) => ({ url: `https://almacen.falso/subida/${clave}`, metodo: "PUT" }),
    urlLectura: async (clave) => `https://almacen.falso/${clave}`,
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
    // flag "wx": una clave ya usada nunca se sobrescribe.
    try { await writeFile(join(dir, clave), bytes, { flag: "wx" }); }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") return c.json({ error: "Ese archivo ya fue subido" }, 409);
      throw e;
    }
    return c.json({ ok: true });
  });

  rutas.get("/:clave", requiereSesion, async (c) => {
    const clave = claveDe(c);
    const bytes = await readFile(join(dir, clave)).catch(() => { throw new ErrorDominio("Archivo no encontrado", "no_encontrado"); });
    const tipo = Object.entries(EXTENSION_POR_TIPO).find(([, ext]) => clave.endsWith(`.${ext}`))![0];
    return new Response(bytes, { headers: { "content-type": tipo } });
  });

  return {
    urlSubida: async (clave) => ({ url: `/api/archivos/local/${clave}`, metodo: "PUT" }),
    urlLectura: async (clave) => `/api/archivos/local/${clave}`,
    rutasLocales: rutas,
  };
}
