import { eq, inArray } from "drizzle-orm";
import type { Db } from "../db/cliente";
import { archivo } from "../db/schema";
import { ErrorDominio } from "../domain/errores";
import type { AlmacenArchivos } from "./archivos";

/** URL de lectura de un archivo, o null si todavía no se puede leer (por ejemplo, una subida sin terminar). */
export async function urlDeArchivo(almacen: AlmacenArchivos, fila: { clave: string; url: string | null }): Promise<string | null> {
  try { return await almacen.urlLectura(fila.clave, fila.url); } catch { return null; }
}

/** URL de lectura de cada archivo de imagen, por id. Los ids vacíos o inexistentes no aparecen. */
export async function urlsDeArchivos(db: Db, almacen: AlmacenArchivos, ids: (string | null)[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter((x): x is string => !!x))];
  if (unicos.length === 0) return new Map();
  const filas = await db.select({ id: archivo.id, clave: archivo.clave, url: archivo.url }).from(archivo).where(inArray(archivo.id, unicos));
  const urls = await Promise.all(filas.map(async (f) => [f.id, await urlDeArchivo(almacen, f)] as const));
  return new Map(urls.filter((x): x is readonly [string, string] => x[1] !== null));
}

/** La foto de un modelo o material tiene que ser un archivo ya subido y de tipo imagen (no un PDF). */
export const verificarImagen = (db: Db, archivoId: string): Promise<void> => verificarImagenes(db, [archivoId]);

export async function verificarImagenes(db: Db, archivoIds: string[]): Promise<void> {
  if (archivoIds.length === 0) return;
  const tipos = new Map((await db.select({ id: archivo.id, tipo: archivo.tipo }).from(archivo).where(inArray(archivo.id, archivoIds))).map((a) => [a.id, a.tipo]));
  for (const id of archivoIds) {
    const tipo = tipos.get(id);
    if (!tipo) throw new ErrorDominio("El archivo no existe: sube la imagen primero");
    if (!tipo.startsWith("image/")) throw new ErrorDominio("La foto debe ser una imagen JPEG, PNG o WebP, no un PDF");
  }
}
