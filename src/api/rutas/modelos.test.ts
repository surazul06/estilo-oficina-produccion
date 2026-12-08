import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { eq, sql } from "drizzle-orm";
import { material, versionModelo } from "../../db/schema";

async function entorno() {
  const deps = await depsDePrueba();
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const [tubo] = await deps.db.insert(material).values({ nombre: "Tubo 2x2", tipo: "tubo", unidadCompra: "barra", unidadConsumo: "m", factorConversion: 6 }).returning();
  return { app: crearApp(deps), mel: mel!.id, tubo: tubo!.id };
}
const MESA = { codigo: "M-A1", nombre: "Mesa 2.00x1.00", nivel: "secundaria", categoria: "mesa" };
const id = async (res: Response) => ((await res.json()) as { id: string }).id;

async function modeloConVersion(app: ReturnType<typeof crearApp>, modelo: object = MESA) {
  const m = await id(await app.request("/api/modelos", json("diseno", modelo)));
  const v = await id(await app.request(`/api/modelos/${m}/versiones`, json("diseno", {})));
  return { m, v };
}
const despiece = (mel: string, tubo: string) => ({
  piezas: [
    { nombre: "Tablero", area: "melamina", materialId: mel, largoMm: 2000, anchoMm: 1000, cantidadPorUnidad: 1, claveColor: "melamina", cantoL1: "grueso", cantoL2: "grueso", cantoA1: "grueso", cantoA2: "grueso" },
    { nombre: "Pata", area: "metal", materialId: tubo, consumoPorUnidad: 2.9, cantidadPorUnidad: 4, claveColor: "metal" },
  ],
  accesorios: [],
});

test("diseño crea un modelo y su primera versión queda en borrador; la segunda es la número 2", async () => {
  const { app } = await entorno();
  const m = await id(await app.request("/api/modelos", json("diseno", MESA)));
  const v1 = await (await app.request(`/api/modelos/${m}/versiones`, json("diseno", {}))).json();
  const v2 = await (await app.request(`/api/modelos/${m}/versiones`, json("diseno", {}))).json();
  expect(v1).toMatchObject({ numero: 1, estado: "borrador", fuente: "manual" });
  expect(v2).toMatchObject({ numero: 2 });
});

test("dos modelos con el mismo código → 409", async () => {
  const { app } = await entorno();
  await app.request("/api/modelos", json("diseno", MESA));
  expect((await app.request("/api/modelos", json("diseno", MESA))).status).toBe(409);
});

test("ventas no puede editar la biblioteca → 403, pero sí verla", async () => {
  const { app } = await entorno();
  expect((await app.request("/api/modelos", json("ventas", MESA))).status).toBe(403);
  expect((await app.request("/api/modelos", { headers: { "x-rol": "ventas" } })).status).toBe(200);
});

test("el despiece se guarda y se lee, con piezas por unidad", async () => {
  const { app, mel, tubo } = await entorno();
  const { v } = await modeloConVersion(app);
  expect((await app.request(`/api/versiones/${v}/despiece`, json("diseno", despiece(mel, tubo), "PUT"))).status).toBe(200);
  const lectura = (await (await app.request(`/api/versiones/${v}`, { headers: { "x-rol": "planta" } })).json()) as { piezas: { nombre: string; cantidadPorUnidad: number; cantoL1: string | null }[] };
  expect(lectura.piezas.map((p) => [p.nombre, p.cantidadPorUnidad])).toEqual([["Tablero", 1], ["Pata", 4]]);
  expect(lectura.piezas[0]!.cantoL1).toBe("grueso");
});

test("guardar el despiece de nuevo lo reemplaza y no lo acumula", async () => {
  const { app, mel, tubo } = await entorno();
  const { v } = await modeloConVersion(app);
  for (let i = 0; i < 2; i++) await app.request(`/api/versiones/${v}/despiece`, json("diseno", despiece(mel, tubo), "PUT"));
  const lectura = (await (await app.request(`/api/versiones/${v}`, { headers: { "x-rol": "diseno" } })).json()) as { piezas: unknown[] };
  expect(lectura.piezas.length).toBe(2);
});

test("el consumo de una pieza de melamina se calcula de sus medidas y el de un tercero, de su cantidad", async () => {
  const { app, mel } = await entorno();
  const { v } = await modeloConVersion(app);
  await app.request(`/api/versiones/${v}/despiece`, json("diseno", {
    piezas: [
      { nombre: "Techo", area: "melamina", materialId: mel, largoMm: 400, anchoMm: 450, cantidadPorUnidad: 1 },
      { nombre: "Asiento polipropileno", area: "tercero", cantidadPorUnidad: 1 },
    ],
    accesorios: [],
  }, "PUT"));
  const { piezas } = (await (await app.request(`/api/versiones/${v}`, { headers: { "x-rol": "diseno" } })).json()) as { piezas: { nombre: string; consumoPorUnidad: number }[] };
  expect(piezas.find((p) => p.nombre === "Techo")!.consumoPorUnidad).toBeCloseTo(0.18);
  expect(piezas.find((p) => p.nombre === "Asiento polipropileno")!.consumoPorUnidad).toBe(1);
});

test("una pieza de melamina sin largo o ancho → 400", async () => {
  const { app, mel } = await entorno();
  const { v } = await modeloConVersion(app);
  const res = await app.request(`/api/versiones/${v}/despiece`, json("diseno", { piezas: [{ nombre: "Techo", area: "melamina", materialId: mel, largoMm: 400 }], accesorios: [] }, "PUT"));
  expect(res.status).toBe(400);
});

test("una pieza propia sin material, o con un material que no existe → 400", async () => {
  const { app } = await entorno();
  const { v } = await modeloConVersion(app);
  const pieza = { nombre: "Pata", area: "metal", consumoPorUnidad: 2 };
  expect((await app.request(`/api/versiones/${v}/despiece`, json("diseno", { piezas: [pieza], accesorios: [] }, "PUT"))).status).toBe(400);
  expect((await app.request(`/api/versiones/${v}/despiece`, json("diseno", { piezas: [{ ...pieza, materialId: "no-existe" }], accesorios: [] }, "PUT"))).status).toBe(400);
});

test("validar guarda quién y cuándo; validar sin piezas → 400", async () => {
  const { app, mel, tubo } = await entorno();
  const { v } = await modeloConVersion(app);
  expect((await app.request(`/api/versiones/${v}/validar`, json("diseno"))).status).toBe(400);
  await app.request(`/api/versiones/${v}/despiece`, json("diseno", despiece(mel, tubo), "PUT"));
  const res = await app.request(`/api/versiones/${v}/validar`, json("diseno"));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ estado: "validada", validadaPor: "usuario-diseno" });
});

test("editar el despiece de una versión validada → 409", async () => {
  const { app, mel, tubo } = await entorno();
  const { v } = await modeloConVersion(app);
  await app.request(`/api/versiones/${v}/despiece`, json("diseno", despiece(mel, tubo), "PUT"));
  await app.request(`/api/versiones/${v}/validar`, json("diseno"));
  expect((await app.request(`/api/versiones/${v}/despiece`, json("diseno", despiece(mel, tubo), "PUT"))).status).toBe(409);
  expect((await app.request(`/api/versiones/${v}/validar`, json("diseno"))).status).toBe(409);
});

test("una versión validada se puede marcar obsoleta; una en borrador, no", async () => {
  const { app, mel, tubo } = await entorno();
  const { v } = await modeloConVersion(app);
  expect((await app.request(`/api/versiones/${v}/obsoleta`, json("diseno"))).status).toBe(409);
  await app.request(`/api/versiones/${v}/despiece`, json("diseno", despiece(mel, tubo), "PUT"));
  await app.request(`/api/versiones/${v}/validar`, json("diseno"));
  expect(await (await app.request(`/api/versiones/${v}/obsoleta`, json("diseno"))).json()).toMatchObject({ estado: "obsoleta" });
});

test("la búsqueda 'armario' encuentra 'Armario docente' y 'ARMARIO'", async () => {
  const { app } = await entorno();
  await app.request("/api/modelos", json("diseno", { codigo: "A1", nombre: "Armario docente", categoria: "armario" }));
  await app.request("/api/modelos", json("diseno", { codigo: "A2", nombre: "ARMARIO", categoria: "armario" }));
  await app.request("/api/modelos", json("diseno", MESA));
  const lista = (await (await app.request("/api/modelos?q=armario", { headers: { "x-rol": "ventas" } })).json()) as { nombre: string }[];
  expect(lista.map((m) => m.nombre).sort()).toEqual(["ARMARIO", "Armario docente"]);
});

test("la búsqueda ignora tildes: 'banca' encuentra 'Bánca'", async () => {
  const { app } = await entorno();
  await app.request("/api/modelos", json("diseno", { codigo: "B1", nombre: "Bánca redonda", categoria: "banca" }));
  const lista = (await (await app.request("/api/modelos?q=banca", { headers: { "x-rol": "ventas" } })).json()) as { nombre: string }[];
  expect(lista.map((m) => m.nombre)).toEqual(["Bánca redonda"]);
});

test("los filtros por nivel y categoría dejan solo los modelos que coinciden", async () => {
  const { app } = await entorno();
  await app.request("/api/modelos", json("diseno", MESA));
  await app.request("/api/modelos", json("diseno", { codigo: "S1", nombre: "Silla inicial", nivel: "inicial", categoria: "silla" }));
  const por = async (qs: string) => ((await (await app.request(`/api/modelos?${qs}`, { headers: { "x-rol": "ventas" } })).json()) as unknown[]).length;
  expect(await por("nivel=inicial")).toBe(1);
  expect(await por("categoria=mesa")).toBe(1);
  expect(await por("nivel=inicial&categoria=mesa")).toBe(0);
});

test("una pieza de metal sin consumo estimado se guarda (Planta ingresa el optimizado de tubos a mano)", async () => {
  const { app, tubo } = await entorno();
  const { v } = await modeloConVersion(app);
  const pata = { nombre: "Pata", area: "metal", materialId: tubo, cantidadPorUnidad: 4, claveColor: "metal" };
  expect((await app.request(`/api/versiones/${v}/despiece`, json("diseno", { piezas: [pata], accesorios: [] }, "PUT"))).status).toBe(200);
  const lectura = (await (await app.request(`/api/versiones/${v}`, { headers: { "x-rol": "planta" } })).json()) as { piezas: { consumoPorUnidad: number | null }[] };
  expect(lectura.piezas[0]!.consumoPorUnidad).toBeNull();
});

import { archivo } from "../../db/schema";

async function archivoDe(app: ReturnType<typeof crearApp>, deps: Awaited<ReturnType<typeof depsDePrueba>>, tipo: string, clave: string) {
  void app;
  return (await deps.db.insert(archivo).values({ tipo, clave, nombreOriginal: clave, tamanoBytes: 10 }).returning())[0]!.id;
}

test("el plano de una versión en borrador se guarda (PDF o imagen) y se lee con su URL", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const { v } = await modeloConVersion(app);
  const pdf = await archivoDe(app, deps, "application/pdf", "plano.pdf");
  expect((await app.request(`/api/versiones/${v}/plano`, json("diseno", { archivoId: pdf }, "PUT"))).status).toBe(200);
  const lectura = (await (await app.request(`/api/versiones/${v}`, { headers: { "x-rol": "planta" } })).json()) as { planoUrl: string | null; planoTipo: string | null };
  expect(lectura).toMatchObject({ planoUrl: "https://almacen.falso/plano.pdf", planoTipo: "application/pdf" });
  const foto = await archivoDe(app, deps, "image/png", "plano.png");
  expect((await app.request(`/api/versiones/${v}/plano`, json("diseno", { archivoId: foto }, "PUT"))).status).toBe(200);
});

test("el plano se puede quitar con null; un archivo inexistente se rechaza (400)", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const { v } = await modeloConVersion(app);
  expect((await app.request(`/api/versiones/${v}/plano`, json("diseno", { archivoId: "no-existe" }, "PUT"))).status).toBe(400);
  expect((await app.request(`/api/versiones/${v}/plano`, json("diseno", { archivoId: null }, "PUT"))).status).toBe(200);
});

test("solo Diseño cambia el plano (403) y una versión validada ya no lo cambia (409)", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const { v } = await modeloConVersion(app);
  const pdf = await archivoDe(app, deps, "application/pdf", "plano.pdf");
  expect((await app.request(`/api/versiones/${v}/plano`, json("planta", { archivoId: pdf }, "PUT"))).status).toBe(403);
  await app.request(`/api/versiones/${v}/despiece`, json("diseno", { piezas: [{ nombre: "Tabla", area: "tercero", cantidadPorUnidad: 1 }], accesorios: [] }, "PUT"));
  await app.request(`/api/versiones/${v}/validar`, json("diseno"));
  expect((await app.request(`/api/versiones/${v}/plano`, json("diseno", { archivoId: pdf }, "PUT"))).status).toBe(409);
});

test("clonar un modelo crea otro con código nuevo, versión 1 en borrador y el despiece copiado", async () => {
  const { app, mel, tubo } = await entorno();
  const { m, v } = await modeloConVersion(app);
  await app.request(`/api/versiones/${v}/despiece`, json("diseno", despiece(mel, tubo), "PUT"));
  await app.request(`/api/versiones/${v}/validar`, json("diseno", {}));

  const res = await app.request(`/api/modelos/${m}/clonar`, json("diseno", { codigo: "M-A2", nombre: "Mesa 1.20x0.60" }));
  expect(res.status).toBe(201);
  const copia = (await res.json()) as { id: string; codigo: string; nivel: string; categoria: string; versionId: string };
  expect(copia).toMatchObject({ codigo: "M-A2", nivel: "secundaria", categoria: "mesa" });
  expect(copia.id).not.toBe(m);

  const lectura = (await (await app.request(`/api/versiones/${copia.versionId}`, { headers: { "x-rol": "planta" } })).json()) as { numero: number; estado: string; piezas: { nombre: string; materialId: string }[] };
  expect(lectura).toMatchObject({ numero: 1, estado: "borrador" });
  expect(lectura.piezas.map((p) => p.nombre).sort()).toEqual(["Pata", "Tablero"]);

  // el original queda igual (validada, con sus 2 piezas)
  const original = (await (await app.request(`/api/versiones/${v}`, { headers: { "x-rol": "planta" } })).json()) as { estado: string; piezas: unknown[] };
  expect(original).toMatchObject({ estado: "validada" });
  expect(original.piezas).toHaveLength(2);
});

test("clonar con un código que ya existe → 409; sin permiso de biblioteca → 403; modelo inexistente → 404", async () => {
  const { app } = await entorno();
  const { m } = await modeloConVersion(app);
  expect((await app.request(`/api/modelos/${m}/clonar`, json("diseno", { codigo: "M-A1", nombre: "Otra" }))).status).toBe(409);
  expect((await app.request(`/api/modelos/${m}/clonar`, json("ventas", { codigo: "M-X", nombre: "Otra" }))).status).toBe(403);
  expect((await app.request(`/api/modelos/no-existe/clonar`, json("diseno", { codigo: "M-X", nombre: "Otra" }))).status).toBe(404);
});

test("un código que solo difiere en mayúsculas o espacios cuenta como repetido, al crear y al clonar", async () => {
  const { app } = await entorno();
  const { m } = await modeloConVersion(app);
  expect((await app.request(`/api/modelos/${m}/clonar`, json("diseno", { codigo: "m-a1", nombre: "Otra" }))).status).toBe(409);
  expect((await app.request(`/api/modelos/${m}/clonar`, json("diseno", { codigo: "  M-A1  ", nombre: "Otra" }))).status).toBe(409);
  expect((await app.request("/api/modelos", json("diseno", { ...MESA, codigo: "m-a1" }))).status).toBe(409);
});

test("clonar es de una sola vez: si falla a mitad, no queda un modelo parcial y se puede reintentar", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const { m, v } = await modeloConVersion(app);
  await app.request(`/api/versiones/${v}/despiece`, json("diseno", { piezas: [{ nombre: "Tabla", area: "tercero", cantidadPorUnidad: 1 }], accesorios: [{ materialId: mel!.id, cantidadPorUnidad: 2, area: "melamina" }] }, "PUT"));
  // Una falla real en el último paso de la copia (los accesorios).
  await deps.db.run(sql`create trigger falla_accesorio before insert on accesorio_modelo when new.cantidad_por_unidad = 2 and (select count(*) from modelo) > 1 begin select raise(abort, 'falla de prueba'); end`);
  const fallido = await app.request(`/api/modelos/${m}/clonar`, json("diseno", { codigo: "M-NUEVO", nombre: "Otra" }));
  expect(fallido.status).toBeGreaterThanOrEqual(500);
  const modelos = (await (await app.request("/api/modelos", { headers: { "x-rol": "diseno" } })).json()) as { codigo: string }[];
  expect(modelos.map((x) => x.codigo)).toEqual(["M-A1"]); // ni el modelo, ni su versión, ni sus piezas quedaron a medias

  await deps.db.run(sql`drop trigger falla_accesorio`);
  expect((await app.request(`/api/modelos/${m}/clonar`, json("diseno", { codigo: "M-NUEVO", nombre: "Otra" }))).status).toBe(201);
});

test("la guarda del despiece: la sentencia falla a propósito cuando la versión ya no es borrador", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const m = ((await (await app.request("/api/modelos", json("diseno", { codigo: "G-1", nombre: "G", categoria: "mesa" }))).json()) as { id: string }).id;
  const v = ((await (await app.request(`/api/modelos/${m}/versiones`, json("diseno", {}))).json()) as { id: string }).id;
  const guarda = sql`select case when exists (select 1 from version_modelo where id = ${v} and estado = 'borrador') then 1 else abs(-9223372036854775807 - 1) end`;
  await deps.db.batch([deps.db.run(guarda)]); // borrador: pasa
  await deps.db.update(versionModelo).set({ estado: "validada" }).where(eq(versionModelo.id, v));
  await expect(deps.db.batch([deps.db.run(guarda)])).rejects.toThrow(); // validada: se rechaza
});
