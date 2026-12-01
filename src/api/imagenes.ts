import { eq, inArray } from "drizzle-orm";
import type { Db } from "../db/cliente";
import { archivo } from "../db/schema";
import { ErrorDominio } from "../domain/errores";
import type { AlmacenArchivos } from "./archivos";

/** URL de lectura de cada archivo de imagen, por id. Los ids vacíos o inexistentes no aparecen. */
export async function urlsDeArchivos(db: Db, almacen: AlmacenArchivos, ids: (string | null)[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter((x): x is string => !!x))];
  if (unicos.length === 0) return new Map();
  const filas = await db.select({ id: archivo.id, clave: archivo.clave }).from(archivo).where(inArray(archivo.id, unicos));
  const urls = await Promise.all(filas.map(async (f) => [f.id, await almacen.urlLectura(f.clave)] as const));
  return new Map(urls);
}

/** La foto de un modelo o material tiene que ser un archivo ya subido y de tipo imagen (no un PDF). */
export async function verificarImagen(db: Db, archivoId: string): Promise<void> {
  const [a] = await db.select({ tipo: archivo.tipo }).from(archivo).where(eq(archivo.id, archivoId));
  if (!a) throw new ErrorDominio("El archivo no existe: sube la imagen primero");
  if (!a.tipo.startsWith("image/")) throw new ErrorDominio("La foto debe ser una imagen JPEG, PNG o WebP, no un PDF");
}
