import { createClient } from "@libsql/client";
import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";

const FORMATO = /^\d{4}-\d{2}-\d{2}_\d{4}$/;
const dos = (n: number) => String(n).padStart(2, "0");

/** Nombre ordenable por fecha, en hora local: 2026-12-03_2005. */
export const nombreDeCarpeta = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}_${dos(d.getHours())}${dos(d.getMinutes())}`;

/**
 * Copia la base y los archivos subidos a `destino/AAAA-MM-DD_HHMM/` y borra los respaldos más viejos
 * (solo carpetas con ese formato de nombre). Devuelve la carpeta creada.
 * La base se copia con VACUUM INTO: queda consistente aunque el servidor esté escribiendo.
 */
export async function respaldar(o: { url: string; dirArchivos: string; destino: string; conservar?: number; ahora?: Date }): Promise<string> {
  if (!o.url.startsWith("file:")) throw new Error("El respaldo solo trabaja con una base de archivo local (file:…)");
  const carpeta = join(o.destino, nombreDeCarpeta(o.ahora ?? new Date()));
  await mkdir(carpeta, { recursive: true });

  const cliente = createClient({ url: o.url });
  try {
    await cliente.execute({ sql: "VACUUM INTO ?", args: [join(carpeta, "estilo.db")] });
  } finally {
    cliente.close();
  }
  await cp(o.dirArchivos, join(carpeta, "archivos"), { recursive: true }).catch((e: NodeJS.ErrnoException) => { if (e.code !== "ENOENT") throw e; });

  const respaldos = (await readdir(o.destino)).filter((n) => FORMATO.test(n)).sort();
  for (const viejo of respaldos.slice(0, Math.max(0, respaldos.length - (o.conservar ?? 14)))) await rm(join(o.destino, viejo), { recursive: true, force: true });
  return carpeta;
}
