import { test, expect } from "bun:test";
import { eq } from "drizzle-orm";
import { crearApp } from "../app";
import { contarConsultas, depsDePrueba, json } from "../prueba";
import { archivo, itemProyecto, modelo, proyecto, versionModelo } from "../../db/schema";

async function entorno() {
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30, accesoAbierto: true } });
  const [m] = await deps.db.insert(modelo).values({ codigo: "ESC-DOC", nombre: "Escritorio docente", categoria: "escritorio" }).returning();
  const [v] = await deps.db.insert(versionModelo).values({ modeloId: m!.id, numero: 1, estado: "validada" }).returning();
  const [a] = await deps.db.insert(archivo).values({ tipo: "application/pdf", clave: "op.pdf", nombreOriginal: "OP.pdf", tamanoBytes: 10 }).returning();
  return { deps, app: crearApp(deps), versionId: v!.id, archivoId: a!.id };
}
const OP = (extra: object = {}) => ({
  proyecto: { nombre: "CETPRO Guadalupe", cliente: "Consorcio Ejecutor A8", codigoOp: "Z0100-164", fechaDespacho: "2026-12-02", normaAplicable: "minedu_ebr" },
  items: [
    { descripcion: "Escritorio para docentes", cantidad: 11, colores: { melamina: "Haya", canto: "Negro" } },
    { descripcion: "Anaquel metálico", cantidad: 6, colores: { metal: "RAL negro texturado" } },
  ],
  ...extra,
});

test("importar crea el proyecto con todos sus ítems por revisar, con cantidades y colores", async () => {
  const { deps, app } = await entorno();
  const r = await app.request("/api/proyectos/importar", json("ventas", OP()));
  expect(r.status).toBe(201);
  const { proyectoId, items } = (await r.json()) as { proyectoId: string; items: number };
  expect(items).toBe(2);
  const [p] = await deps.db.select().from(proyecto).where(eq(proyecto.id, proyectoId));
  expect(p).toMatchObject({ nombre: "CETPRO Guadalupe", codigoOp: "Z0100-164", normaAplicable: "minedu_ebr" });
  expect(p!.fechaDespacho!.toISOString().slice(0, 10)).toBe("2026-12-02");
  const filas = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId));
  expect(filas.map((i) => [i.descripcion, i.cantidad, i.estado]).sort()).toEqual([["Anaquel metálico", 6, "por_revisar"], ["Escritorio para docentes", 11, "por_revisar"]]);
  expect(filas.find((i) => i.cantidad === 11)!.colores).toEqual({ melamina: "Haya", canto: "Negro" });
});

test("los ítems enlazan a la versión validada del modelo cuando se indica", async () => {
  const { deps, app, versionId } = await entorno();
  const cuerpo = OP();
  cuerpo.items[0] = { ...cuerpo.items[0]!, versionModeloId: versionId } as never;
  const { proyectoId } = (await (await app.request("/api/proyectos/importar", json("ventas", cuerpo))).json()) as { proyectoId: string };
  const filas = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId));
  expect(filas.find((i) => i.cantidad === 11)!.versionModeloId).toBe(versionId);
  expect(filas.find((i) => i.cantidad === 6)!.versionModeloId).toBeNull();
});

test("el PDF de la OP queda como archivo fuente de todos los ítems", async () => {
  const { deps, app, archivoId } = await entorno();
  const { proyectoId } = (await (await app.request("/api/proyectos/importar", json("ventas", OP({ archivoFuenteId: archivoId })))).json()) as { proyectoId: string };
  const filas = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId));
  expect(filas.every((i) => i.archivoFuenteId === archivoId)).toBe(true);
});

test("importar dos veces la misma OP se rechaza (409) y no duplica nada", async () => {
  const { deps, app } = await entorno();
  expect((await app.request("/api/proyectos/importar", json("ventas", OP()))).status).toBe(201);
  const r = await app.request("/api/proyectos/importar", json("ventas", OP()));
  expect(r.status).toBe(409);
  expect(((await r.json()) as { error: string }).error).toMatch(/Z0100-164/);
  expect((await deps.db.select().from(proyecto)).length).toBe(1);
  expect((await deps.db.select().from(itemProyecto)).length).toBe(2);
});

test("si algo falla (una versión que no existe) no se crea nada: ni el proyecto ni los ítems", async () => {
  const { deps, app } = await entorno();
  const cuerpo = OP();
  cuerpo.items[1] = { ...cuerpo.items[1]!, versionModeloId: "no-existe" } as never;
  expect((await app.request("/api/proyectos/importar", json("ventas", cuerpo))).status).toBe(400);
  expect((await deps.db.select().from(proyecto)).length).toBe(0);
  expect((await deps.db.select().from(itemProyecto)).length).toBe(0);
});

test("un archivo fuente que no existe se rechaza (400)", async () => {
  const { app } = await entorno();
  expect((await app.request("/api/proyectos/importar", json("ventas", OP({ archivoFuenteId: "no-existe" })))).status).toBe(400);
});

test("sin ítems, o con una cantidad inválida, se rechaza (400)", async () => {
  const { app } = await entorno();
  expect((await app.request("/api/proyectos/importar", json("ventas", OP({ items: [] })))).status).toBe(400);
  expect((await app.request("/api/proyectos/importar", json("ventas", OP({ items: [{ descripcion: "X", cantidad: 0 }] })))).status).toBe(400);
});

test("solo Ventas, Diseño y Gerencia importan; Planta (403) y el visor sin entrar (401) no", async () => {
  const { app } = await entorno();
  expect((await app.request("/api/proyectos/importar", json("planta", OP()))).status).toBe(403);
  expect((await app.request("/api/proyectos/importar", json(null, OP()))).status).toBe(401);
  expect((await app.request("/api/proyectos/importar", json("diseno", OP({ proyecto: { ...OP().proyecto, codigoOp: "Z0100-999" } })))).status).toBe(201);
});

async function imagenes(deps: Awaited<ReturnType<typeof entorno>>["deps"]) {
  const [mini] = await deps.db.insert(archivo).values({ tipo: "image/jpeg", clave: "item1-mini.jpg", nombreOriginal: "item1-mini.jpg", tamanoBytes: 10 }).returning();
  const [ficha] = await deps.db.insert(archivo).values({ tipo: "image/jpeg", clave: "item1-ficha.jpg", nombreOriginal: "item1-ficha.jpg", tamanoBytes: 10 }).returning();
  return { mini: mini!.id, ficha: ficha!.id };
}
const conImagenes = (versionId: string, mini: string, ficha: string) => {
  const cuerpo = OP();
  cuerpo.items[0] = { ...cuerpo.items[0]!, versionModeloId: versionId, imagenArchivoId: mini, fichaArchivoId: ficha } as never;
  return cuerpo;
};

test("importar guarda la imagen y la ficha de cada ítem y las devuelve en el avance", async () => {
  const { deps, app, versionId } = await entorno();
  const { mini, ficha } = await imagenes(deps);
  const r = await app.request("/api/proyectos/importar", json("ventas", conImagenes(versionId, mini, ficha)));
  expect(r.status).toBe(201);
  const { proyectoId } = (await r.json()) as { proyectoId: string };
  const [it] = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId));
  const conFoto = (await deps.db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId))).find((i) => i.imagenArchivoId)!;
  expect(conFoto).toMatchObject({ imagenArchivoId: mini, fichaArchivoId: ficha });
  void it;
  const avance = (await (await app.request(`/api/proyectos/${proyectoId}/avance`, { headers: { "x-rol": "ventas" } })).json()) as { items: { descripcion: string; imagenUrl: string | null; fichaUrl: string | null }[] };
  const fila = avance.items.find((i) => i.descripcion === "Escritorio para docentes")!;
  expect(fila.imagenUrl).toBe("https://almacen.falso/item1-mini.jpg");
  expect(fila.fichaUrl).toBe("https://almacen.falso/item1-ficha.jpg");
});

test("la imagen del ítem pasa a la biblioteca si el modelo aún no tenía foto, y no pisa una que ya tiene", async () => {
  const { deps, app, versionId } = await entorno();
  const { mini, ficha } = await imagenes(deps);
  await app.request("/api/proyectos/importar", json("ventas", conImagenes(versionId, mini, ficha)));
  const [m] = await deps.db.select().from(modelo).where(eq(modelo.codigo, "ESC-DOC"));
  expect(m!.imagenArchivoId).toBe(mini);
  const [otra] = await deps.db.insert(archivo).values({ tipo: "image/jpeg", clave: "otra.jpg", nombreOriginal: "otra.jpg", tamanoBytes: 10 }).returning();
  const cuerpo = conImagenes(versionId, otra!.id, ficha);
  cuerpo.proyecto.codigoOp = "Z0100-999";
  await app.request("/api/proyectos/importar", json("ventas", cuerpo));
  const [despues] = await deps.db.select().from(modelo).where(eq(modelo.codigo, "ESC-DOC"));
  expect(despues!.imagenArchivoId).toBe(mini); // la foto de la biblioteca manda
});

test("las imágenes deben existir y ser imágenes (400)", async () => {
  const { deps, app, versionId, archivoId } = await entorno(); // archivoId es un PDF
  const { mini, ficha } = await imagenes(deps);
  const r1 = await app.request("/api/proyectos/importar", json("ventas", conImagenes(versionId, archivoId, ficha)));
  expect(r1.status).toBe(400);
  const r2 = await app.request("/api/proyectos/importar", json("ventas", conImagenes(versionId, mini, "no-existe")));
  expect(r2.status).toBe(400);
});

test("un ítem con el código de un modelo validado se enlaza solo; con un código desconocido o de otro tipo de mueble, no", async () => {
  const { deps, app, versionId } = await entorno();
  const cuerpo = OP();
  cuerpo.items[0] = { ...cuerpo.items[0]!, codigo: "esc-doc", material: "Melamina", medida: "120x60x80" } as never;
  cuerpo.items[1] = { ...cuerpo.items[1]!, codigo: "ESC-DOC" } as never; // el anaquel no lleva el modelo de un escritorio
  const { proyectoId } = (await (await app.request("/api/proyectos/importar", json("ventas", cuerpo))).json()) as { proyectoId: string };
  const filas = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId));
  const esc = filas.find((i) => i.cantidad === 11)!;
  expect(esc).toMatchObject({ versionModeloId: versionId, codigo: "esc-doc", material: "Melamina", medida: "120x60x80" });
  expect(filas.find((i) => i.cantidad === 6)!.versionModeloId).toBeNull();
});

test("al escribir el código de un ítem ya cargado, se enlaza con el modelo de ese código", async () => {
  const { deps, app, versionId } = await entorno();
  const { proyectoId } = (await (await app.request("/api/proyectos/importar", json("ventas", OP()))).json()) as { proyectoId: string };
  const esc = (await deps.db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, proyectoId))).find((i) => i.cantidad === 11)!;
  const r = await app.request(`/api/items/${esc.id}`, json("ventas", { codigo: "ESC-DOC", tubo: 'Redondo Ø 1"x1.2 mm' }, "PATCH"));
  expect(r.status).toBe(200);
  expect(await r.json()).toMatchObject({ codigo: "ESC-DOC", versionModeloId: versionId, tubo: 'Redondo Ø 1"x1.2 mm' });
});

test("importar muchos ítems hace las mismas consultas que importar pocos", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const importar = (n: number) => contarConsultas(deps.db, async () => {
    const r = await app.request("/api/proyectos/importar", json("ventas", { proyecto: { nombre: `OP de ${n}`, cliente: "C", normaAplicable: "expediente" }, items: Array.from({ length: n }, (_, i) => ({ descripcion: `Mesa ${i}`, cantidad: 1, codigo: `M-${i}` })) }));
    expect(r.status).toBe(201);
  });
  expect(await importar(40)).toBe(await importar(2));
});
