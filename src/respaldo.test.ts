import { test, expect } from "bun:test";
import { createClient } from "@libsql/client";
import { mkdtemp, mkdir, writeFile, readFile, readdir, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { respaldar, nombreDeCarpeta } from "./respaldo";

async function entorno() {
  const base = await mkdtemp(join(tmpdir(), "resp-"));
  const archivoDb = join(base, "estilo.db");
  const c = createClient({ url: `file:${archivoDb}` });
  await c.execute("CREATE TABLE t (n INTEGER)");
  await c.execute("INSERT INTO t VALUES (42)");
  c.close();
  const archivos = join(base, "archivos");
  await mkdir(archivos);
  await writeFile(join(archivos, "plano.pdf"), "contenido");
  return { base, url: `file:${archivoDb}`, archivos, destino: join(base, "respaldos") };
}

test("el nombre de la carpeta lleva fecha y hora ordenables", () => {
  expect(nombreDeCarpeta(new Date(2026, 11, 3, 20, 5))).toBe("2026-12-03_2005");
});

test("el respaldo copia la base (con sus datos) y los archivos", async () => {
  const e = await entorno();
  const carpeta = await respaldar({ url: e.url, dirArchivos: e.archivos, destino: e.destino, ahora: new Date(2026, 11, 3, 20, 5) });
  expect(carpeta.endsWith("2026-12-03_2005")).toBe(true);

  const copia = createClient({ url: `file:${join(carpeta, "estilo.db")}` });
  expect((await copia.execute("SELECT n FROM t")).rows[0]?.n).toBe(42);
  copia.close();
  expect(await readFile(join(carpeta, "archivos", "plano.pdf"), "utf8")).toBe("contenido");
});

test("si todavía no hay archivos subidos, igual respalda la base", async () => {
  const e = await entorno();
  const carpeta = await respaldar({ url: e.url, dirArchivos: join(e.base, "no-existe"), destino: e.destino });
  expect(await readdir(carpeta)).toEqual(["estilo.db"]);
});

test("solo conserva los últimos N respaldos y borra los más viejos", async () => {
  const e = await entorno();
  for (const dia of [1, 2, 3, 4]) await respaldar({ url: e.url, dirArchivos: e.archivos, destino: e.destino, conservar: 2, ahora: new Date(2026, 11, dia, 20, 0) });
  expect((await readdir(e.destino)).sort()).toEqual(["2026-12-03_2000", "2026-12-04_2000"]);
});

test("nunca borra carpetas que no son respaldos", async () => {
  const e = await entorno();
  await mkdir(join(e.destino, "mis-fotos"), { recursive: true });
  await respaldar({ url: e.url, dirArchivos: e.archivos, destino: e.destino, conservar: 1, ahora: new Date(2026, 11, 1, 20, 0) });
  await respaldar({ url: e.url, dirArchivos: e.archivos, destino: e.destino, conservar: 1, ahora: new Date(2026, 11, 2, 20, 0) });
  expect((await readdir(e.destino)).sort()).toEqual(["2026-12-02_2000", "mis-fotos"]);
});

test("rechaza una base que no es un archivo local", async () => {
  const e = await entorno();
  await expect(respaldar({ url: "libsql://x.turso.io", dirArchivos: e.archivos, destino: e.destino })).rejects.toThrow("file:");
});

test("la retención no borra una carpeta ajena que solo se llama como un respaldo (sin estilo.db dentro)", async () => {
  const e = await entorno();
  await mkdir(join(e.destino, "2020-01-01_0000"), { recursive: true });
  await writeFile(join(e.destino, "2020-01-01_0000", "mis-cosas.txt"), "no tocar");
  for (const dia of [1, 2, 3]) await respaldar({ url: e.url, dirArchivos: e.archivos, destino: e.destino, conservar: 1, ahora: new Date(2026, 11, dia, 20, 0) });
  expect((await readdir(e.destino)).sort()).toEqual(["2020-01-01_0000", "2026-12-03_2000"]);
});

test("no completa ni modifica una carpeta que ya existía con ese nombre: falla y la deja como estaba", async () => {
  const e = await entorno();
  const ahora = new Date(2026, 11, 3, 20, 5);
  await mkdir(join(e.destino, nombreDeCarpeta(ahora)), { recursive: true });
  await writeFile(join(e.destino, nombreDeCarpeta(ahora), "previo.txt"), "previo");
  await expect(respaldar({ url: e.url, dirArchivos: e.archivos, destino: e.destino, ahora })).rejects.toThrow("Ya existe");
  expect(await readdir(join(e.destino, nombreDeCarpeta(ahora)))).toEqual(["previo.txt"]);
  expect(await readdir(e.destino)).toEqual([nombreDeCarpeta(ahora)]); // sin carpetas temporales sueltas
});

test("el respaldo de archivos no arrastra enlaces simbólicos ni archivos a medio escribir", async () => {
  const e = await entorno();
  await writeFile(join(e.base, "secreto.txt"), "fuera de archivos");
  await symlink(join(e.base, "secreto.txt"), join(e.archivos, "0b7d3a52-1111-2222-3333-444444444444.pdf"));
  await writeFile(join(e.archivos, ".tmp-a-medias"), "parcial");
  const carpeta = await respaldar({ url: e.url, dirArchivos: e.archivos, destino: e.destino });
  expect((await readdir(join(carpeta, "archivos"))).sort()).toEqual(["plano.pdf"]);
});
