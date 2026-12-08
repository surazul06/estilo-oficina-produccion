import { createClient } from "@libsql/client";
import { cp, lstat, mkdir, mkdtemp, readdir, rename, rm, stat } from "node:fs/promises";
import { basename, join } from "node:path";

const FORMATO = /^\d{4}-\d{2}-\d{2}_\d{4}$/;
const dos = (n: number) => String(n).padStart(2, "0");

/** Nombre ordenable por fecha, en hora local: 2026-12-03_2005. */
export const nombreDeCarpeta = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}_${dos(d.getHours())}${dos(d.getMinutes())}`;

const existe = (ruta: string) => stat(ruta).then(() => true, () => false);

/**
 * Copia la base y los archivos subidos a `destino/AAAA-MM-DD_HHMM/` y borra los respaldos más viejos.
 * Devuelve la carpeta creada.
 * - Primero se arma en una carpeta temporal y recién al final se le pone su nombre: nunca queda un respaldo a medias, y una carpeta
 *   que ya existía con ese nombre no se completa ni se modifica (falla).
 * - La base se copia con VACUUM INTO (consistente aunque el servidor esté escribiendo) ANTES que los archivos: así todo archivo que
 *   la copia de la base menciona está en la copia de archivos. Los enlaces simbólicos y los archivos temporales no se copian.
 * - La retención solo borra carpetas con nombre de respaldo que además tienen su estilo.db: lo que otra persona guardó ahí no se toca.
 */
export async function respaldar(o: { url: string; dirArchivos: string; destino: string; conservar?: number; ahora?: Date }): Promise<string> {
  if (!o.url.startsWith("file:")) throw new Error("El respaldo solo trabaja con una base de archivo local (file:…)");
  const nombre = nombreDeCarpeta(o.ahora ?? new Date());
  const carpeta = join(o.destino, nombre);
  await mkdir(o.destino, { recursive: true });
  if (await existe(carpeta)) throw new Error(`Ya existe la carpeta de respaldo ${nombre}: no se modifica. Espera un minuto y repite.`);

  const temporal = await mkdtemp(join(o.destino, ".respaldo-en-curso-"));
  try {
    const cliente = createClient({ url: o.url });
    try {
      await cliente.execute({ sql: "VACUUM INTO ?", args: [join(temporal, "estilo.db")] });
    } finally {
      cliente.close();
    }
    await cp(o.dirArchivos, join(temporal, "archivos"), {
      recursive: true,
      filter: async (origen) => origen === o.dirArchivos || (!basename(origen).startsWith(".") && !(await lstat(origen)).isSymbolicLink()),
    }).catch((e: NodeJS.ErrnoException) => { if (e.code !== "ENOENT") throw e; });
    await rename(temporal, carpeta);
  } catch (e) {
    await rm(temporal, { recursive: true, force: true });
    throw e;
  }

  const propios: string[] = [];
  for (const n of (await readdir(o.destino)).filter((n) => FORMATO.test(n) && n !== nombre).sort()) if (await existe(join(o.destino, n, "estilo.db"))) propios.push(n);
  for (const viejo of propios.slice(0, Math.max(0, propios.length - (o.conservar ?? 14) + 1))) await rm(join(o.destino, viejo), { recursive: true, force: true });
  return carpeta;
}
