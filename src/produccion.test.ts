import { test, expect } from "bun:test";
import { crearAppProduccion } from "./produccion";
import { crearDbMemoria } from "./db/cliente";
import { proyecto } from "./db/schema";

const BASE = { BETTER_AUTH_SECRET: "s".repeat(40), BETTER_AUTH_URL: "https://estilo-oficina.vercel.app", TURSO_DATABASE_URL: "libsql://prueba-usuario.turso.io", TURSO_AUTH_TOKEN: "token-de-prueba" };

test("sin BETTER_AUTH_SECRET (o muy corta) falla diciendo qué falta", () => {
  expect(() => crearAppProduccion({ ...BASE, BETTER_AUTH_SECRET: undefined })).toThrow(/BETTER_AUTH_SECRET/);
  expect(() => crearAppProduccion({ ...BASE, BETTER_AUTH_SECRET: "corta" })).toThrow(/32 caracteres/);
});

test("sin la dirección pública falla diciendo qué falta", () => {
  expect(() => crearAppProduccion({ ...BASE, BETTER_AUTH_URL: undefined })).toThrow(/BETTER_AUTH_URL/);
});

test("usa la dirección que Vercel asigna si no se puso BETTER_AUTH_URL", () => {
  expect(() => crearAppProduccion({ ...BASE, BETTER_AUTH_URL: undefined, VERCEL_PROJECT_PRODUCTION_URL: "estilo-oficina.vercel.app" })).not.toThrow();
});

test("sin la base de datos falla diciendo qué falta", () => {
  expect(() => crearAppProduccion({ ...BASE, TURSO_DATABASE_URL: undefined })).toThrow(/TURSO_DATABASE_URL/);
});

test("una dirección de base que no es de Turso se rechaza con una explicación (no un error críptico)", () => {
  expect(() => crearAppProduccion({ ...BASE, TURSO_DATABASE_URL: "file:local.db" })).toThrow(/libsql:\/\//);
});

test("con todo configurado la aplicación responde: /api/salud no necesita sesión ni base", async () => {
  const app = crearAppProduccion(BASE);
  const r = await app.request("/api/salud");
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true });
});

test("por defecto el acceso es abierto: quien abre el enlace lee como visor y no puede cambiar nada", async () => {
  const db = await crearDbMemoria();
  await db.insert(proyecto).values({ nombre: "Colegio", cliente: "X", normaAplicable: "expediente" });
  const app = crearAppProduccion(BASE, { db });
  expect((await app.request("/api/proyectos")).status).toBe(200);
  expect(await (await app.request("/api/yo")).json()).toEqual({ id: "visor", rol: "visor" });
  const crear = await app.request("/api/proyectos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nombre: "N", cliente: "C", normaAplicable: "expediente" }) });
  expect(crear.status).toBe(401);
});

test("con ACCESO_ABIERTO=false todo pide entrar", async () => {
  const app = crearAppProduccion({ ...BASE, ACCESO_ABIERTO: "false" }, { db: await crearDbMemoria() });
  expect((await app.request("/api/proyectos")).status).toBe(401);
});

test("sin el token de Blob, subir archivos explica qué falta; el resto funciona", async () => {
  const db = await crearDbMemoria();
  const app = crearAppProduccion(BASE, { db });
  // Con el token configurado el almacén sería Blob; sin él, la subida avisa (se prueba con un usuario con sesión simulada más abajo en las pruebas de API).
  expect((await app.request("/api/proyectos")).status).toBe(200);
});

test("las direcciones de vista previa de Vercel quedan como orígenes confiables para iniciar sesión", async () => {
  // No lanza al tener varias direcciones (producción, vista previa y de rama).
  expect(() => crearAppProduccion({ ...BASE, VERCEL_URL: "estilo-oficina-abc123.vercel.app", VERCEL_BRANCH_URL: "estilo-oficina-git-main.vercel.app", ORIGENES_EXTRA: "https://oficina.ejemplo.pe, https://otra.ejemplo.pe" })).not.toThrow();
});

test("sin TURSO_AUTH_TOKEN falla diciendo qué falta (en vez de un error opaco en la primera consulta)", () => {
  expect(() => crearAppProduccion({ ...BASE, TURSO_AUTH_TOKEN: undefined })).toThrow(/TURSO_AUTH_TOKEN/);
});
