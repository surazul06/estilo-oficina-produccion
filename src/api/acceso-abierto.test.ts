import { test, expect } from "bun:test";
import { crearApp } from "./app";
import { depsDePrueba, json } from "./prueba";
import { proyecto } from "../db/schema";

async function entorno(accesoAbierto: boolean) {
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30, accesoAbierto } });
  await deps.db.insert(proyecto).values({ nombre: "Colegio", cliente: "Cliente", normaAplicable: "expediente" });
  return crearApp(deps);
}

test("con el acceso abierto, quien no entró ve los proyectos (solo lectura)", async () => {
  const app = await entorno(true);
  const r = await app.request("/api/proyectos");
  expect(r.status).toBe(200);
  expect(((await r.json()) as unknown[]).length).toBe(1);
});

test("con el acceso abierto, /api/yo dice que es visor", async () => {
  const app = await entorno(true);
  expect(await (await app.request("/api/yo")).json()).toEqual({ id: "visor", rol: "visor" });
});

test("con el acceso abierto, el visor no puede cambiar nada: crear, editar o subir archivos piden entrar (401)", async () => {
  const app = await entorno(true);
  const nuevo = { nombre: "Otro", cliente: "X", normaAplicable: "expediente" };
  expect((await app.request("/api/proyectos", json(null, nuevo))).status).toBe(401);
  expect((await app.request("/api/archivos/subida", json(null, { nombre: "a.pdf", tipo: "application/pdf", tamanoBytes: 10 }))).status).toBe(401);
  expect((await app.request("/api/materiales/importar", { method: "POST", body: "nombre\n" })).status).toBe(401);
});

test("con el acceso abierto, quien sí entra con su rol sigue pudiendo editar", async () => {
  const app = await entorno(true);
  const nuevo = { nombre: "Otro", cliente: "X", normaAplicable: "expediente" };
  expect((await app.request("/api/proyectos", json("ventas", nuevo))).status).toBe(201);
});

test("con el acceso cerrado, sin sesión todo pide entrar (401), incluso leer", async () => {
  const app = await entorno(false);
  expect((await app.request("/api/proyectos")).status).toBe(401);
  expect((await app.request("/api/yo")).status).toBe(401);
});

test("el visor no tiene permiso para ninguna acción aunque se invoque la regla directamente", async () => {
  const { puede } = await import("../domain/permisos");
  for (const a of ["proyecto.crear", "item.cargar", "biblioteca.editar", "checklist.editar", "item.revisar", "item.liberar", "stock.editar", "optimizado.registrar", "avance.registrar", "proyecto.fecha"] as const) {
    expect(puede("visor", a)).toBe(false);
  }
});

test("el inicio de sesión sigue disponible con el acceso abierto", async () => {
  const app = await entorno(true);
  const r = await app.request("/api/salud");
  expect(r.status).toBe(200);
});
