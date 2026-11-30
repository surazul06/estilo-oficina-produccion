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
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, clave), bytes);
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
