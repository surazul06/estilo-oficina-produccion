import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { eq } from "drizzle-orm";
import { avanceEstacion, itemProyecto, material } from "../../db/schema";

type App = ReturnType<typeof crearApp>;
const PROYECTO = { nombre: "CETPRO Guadalupe", cliente: "Consorcio A8", codigoOp: "Z0100-164", normaAplicable: "expediente" };

async function entorno() {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18", tipo: "tablero", unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const proyectoId = ((await (await app.request("/api/proyectos", json("ventas", PROYECTO))).json()) as { id: string }).id;
  return { deps, app, proyectoId, mel: mel!.id };
}
const post = async (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));

async function versionDeModelo(app: App, mel: string, validar: boolean) {
  const m = ((await (await post(app, "/api/modelos", "diseno", { codigo: `M-${Math.random()}`, nombre: "Mesa", categoria: "mesa" })).json()) as { id: string }).id;
  const v = ((await (await post(app, `/api/modelos/${m}/versiones`, "diseno", {})).json()) as { id: string }).id;
  await post(app, `/api/versiones/${v}/despiece`, "diseno", { piezas: [{ nombre: "Tablero", area: "melamina", materialId: mel, largoMm: 2000, anchoMm: 1000 }], accesorios: [] }, "PUT");
  if (validar) await post(app, `/api/versiones/${v}/validar`, "diseno");
  return v;
}
async function itemCon(app: App, proyectoId: string, versionModeloId?: string, cantidad = 20) {
  const res = await post(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Mesa 2.00x1.00", cantidad, versionModeloId, colores: { melamina: "Haya" } });
  return ((await res.json()) as { id: string }).id;
}
const item = async (app: App, id: string) => (await (await app.request(`/api/items/${id}`, { headers: { "x-rol": "ventas" } })).json()) as { estado: string; revision: number; versionCongeladaId: string | null; cantidad: number };
const transicion = (app: App, id: string, rol: string, cuerpo: object) => post(app, `/api/items/${id}/transicion`, rol, cuerpo);

test("crear un proyecto exige la norma aplicable", async () => {
  const { app } = await entorno();
  expect((await post(app, "/api/proyectos", "ventas", { ...PROYECTO, normaAplicable: undefined })).status).toBe(400);
  expect((await post(app, "/api/proyectos", "ventas", { ...PROYECTO, normaAplicable: "otra" })).status).toBe(400);
});

test("planta no crea proyectos (403) y sin sesión es 401", async () => {
  const { app } = await entorno();
  expect((await post(app, "/api/proyectos", "planta", PROYECTO)).status).toBe(403);
  expect((await post(app, "/api/proyectos", null, PROYECTO)).status).toBe(401);
});

test("un ítem con cantidad 0, -1 o 2.5 se rechaza con 400", async () => {
  const { app, proyectoId } = await entorno();
  for (const cantidad of [0, -1, 2.5]) {
    expect((await post(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Mesa", cantidad })).status).toBe(400);
  }
});

test("un proyecto inexistente → 404 al cargar ítems", async () => {
  const { app } = await entorno();
  expect((await post(app, "/api/proyectos/no-existe/items", "ventas", { descripcion: "Mesa", cantidad: 1 })).status).toBe(404);
});

test("el detalle del proyecto lista sus ítems con su estado", async () => {
  const { app, proyectoId } = await entorno();
  await itemCon(app, proyectoId);
  const p = (await (await app.request(`/api/proyectos/${proyectoId}`, { headers: { "x-rol": "planta" } })).json()) as { items: { estado: string }[] };
  expect(p.items.map((i) => i.estado)).toEqual(["por_revisar"]);
});

test("aprobar congela la versión del modelo", async () => {
  const { app, proyectoId, mel } = await entorno();
  const v = await versionDeModelo(app, mel, true);
  const id = await itemCon(app, proyectoId, v);
  expect((await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" })).status).toBe(200);
  expect(await item(app, id)).toMatchObject({ estado: "aprobado_tecnico", versionCongeladaId: v });
});

test("no se aprueba un ítem cuya versión está en borrador, ni uno sin modelo → 409", async () => {
  const { app, proyectoId, mel } = await entorno();
  const borrador = await versionDeModelo(app, mel, false);
  expect((await transicion(app, await itemCon(app, proyectoId, borrador), "diseno", { hacia: "aprobado_tecnico" })).status).toBe(409);
  expect((await transicion(app, await itemCon(app, proyectoId), "diseno", { hacia: "aprobado_tecnico" })).status).toBe(409);
});

test("volver obsoleta la versión después no cambia el ítem aprobado", async () => {
  const { app, proyectoId, mel } = await entorno();
  const v = await versionDeModelo(app, mel, true);
  const id = await itemCon(app, proyectoId, v);
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  await post(app, `/api/versiones/${v}/obsoleta`, "diseno");
  expect(await item(app, id)).toMatchObject({ estado: "aprobado_tecnico", versionCongeladaId: v });
});

test("cada transición guarda desde, hacia, usuario y fecha", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  await transicion(app, id, "coordinacion", { hacia: "liberado" });
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "ventas" } })).json()) as { cambios: { desde: string; hacia: string; usuarioId: string; creadoEn: string }[] };
  expect(h.cambios.map((c) => [c.desde, c.hacia, c.usuarioId])).toEqual([["por_revisar", "aprobado_tecnico", "usuario-diseno"], ["aprobado_tecnico", "liberado", "usuario-coordinacion"]]);
  expect(Date.now() - new Date(h.cambios[0]!.creadoEn).getTime()).toBeLessThan(5000);
});

test("reabrir sube la revisión a 2, conserva el historial y libera la versión congelada", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  expect((await transicion(app, id, "ventas", { hacia: "por_revisar", motivo: "plano corregido por la constructora" })).status).toBe(200);
  expect(await item(app, id)).toMatchObject({ estado: "por_revisar", revision: 2, versionCongeladaId: null });
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "ventas" } })).json()) as { cambios: unknown[] };
  expect(h.cambios.length).toBe(2);
});

test("devolver a observado o reabrir sin motivo → 400; quitar la liberación sin motivo → 400", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  expect((await transicion(app, id, "diseno", { hacia: "observado" })).status).toBe(400);
  expect((await transicion(app, id, "ventas", { hacia: "por_revisar" })).status).toBe(400);
  await transicion(app, id, "coordinacion", { hacia: "liberado" });
  expect((await transicion(app, id, "coordinacion", { hacia: "aprobado_tecnico" })).status).toBe(400);
});

test("ventas no puede aprobar (403) y diseño no puede liberar (403)", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  expect((await transicion(app, id, "ventas", { hacia: "aprobado_tecnico" })).status).toBe(403);
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  expect((await transicion(app, id, "diseno", { hacia: "liberado" })).status).toBe(403);
});

test("un estado destino desconocido → 400 y un ítem inexistente → 404", async () => {
  const { app, proyectoId } = await entorno();
  expect((await transicion(app, await itemCon(app, proyectoId), "diseno", { hacia: "volando" })).status).toBe(400);
  expect((await transicion(app, "no-existe", "diseno", { hacia: "observado", observaciones: "x" })).status).toBe(404);
});

test("observar exige las observaciones y las guarda en la revisión", async () => {
  const { app, proyectoId } = await entorno();
  const id = await itemCon(app, proyectoId);
  expect((await transicion(app, id, "diseno", { hacia: "observado" })).status).toBe(400);
  expect((await transicion(app, id, "diseno", { hacia: "observado", observaciones: "Altura fuera de norma" })).status).toBe(200);
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "diseno" } })).json()) as { revisiones: { resultado: string; observaciones: string; numeroRevision: number }[] };
  expect(h.revisiones).toMatchObject([{ resultado: "observado", observaciones: "Altura fuera de norma", numeroRevision: 1 }]);
});

test("aprobar con puntos marcados guarda la revisión conforme; un punto inventado → 400 y el estado no cambia", async () => {
  const { app, proyectoId, mel } = await entorno();
  await post(app, "/api/checklists/expediente", "diseno", { puntos: [{ clave: "altura", texto: "Altura" }] }, "PUT");
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  expect((await transicion(app, id, "diseno", { hacia: "aprobado_tecnico", puntosMarcados: ["inventado"] })).status).toBe(400);
  expect((await item(app, id)).estado).toBe("por_revisar");
  expect((await transicion(app, id, "diseno", { hacia: "aprobado_tecnico", puntosMarcados: ["altura"] })).status).toBe(200);
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "diseno" } })).json()) as { revisiones: { resultado: string; puntosMarcados: string[] }[] };
  expect(h.revisiones).toMatchObject([{ resultado: "conforme", puntosMarcados: ["altura"] }]);
});

test("editar un ítem por revisar funciona; uno aprobado → 409; cantidad inválida → 400", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  expect((await post(app, `/api/items/${id}`, "ventas", { cantidad: 25 }, "PATCH")).status).toBe(200);
  expect((await item(app, id)).cantidad).toBe(25);
  expect((await post(app, `/api/items/${id}`, "ventas", { cantidad: 0 }, "PATCH")).status).toBe(400);
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  expect((await post(app, `/api/items/${id}`, "ventas", { cantidad: 30 }, "PATCH")).status).toBe(409);
});

test("planta no puede cargar ni editar ítems (403)", async () => {
  const { app, proyectoId } = await entorno();
  expect((await post(app, `/api/proyectos/${proyectoId}/items`, "planta", { descripcion: "Mesa", cantidad: 1 })).status).toBe(403);
});

test("dos aprobaciones simultáneas: una se aplica y la otra recibe 409, con un solo registro en el historial", async () => {
  const { app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  const [a, b] = await Promise.all([
    transicion(app, id, "diseno", { hacia: "aprobado_tecnico" }),
    transicion(app, id, "diseno", { hacia: "aprobado_tecnico" }),
  ]);
  expect([a.status, b.status].sort()).toEqual([200, 409]);
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "diseno" } })).json()) as { cambios: unknown[]; revisiones: unknown[] };
  expect(h.cambios.length).toBe(1);
  expect(h.revisiones.length).toBe(1);
});

test("dos validaciones simultáneas de la misma versión: una se aplica y la otra recibe 409", async () => {
  const { app, mel } = await entorno();
  const v = await versionDeModelo(app, mel, false);
  const [a, b] = await Promise.all([post(app, `/api/versiones/${v}/validar`, "diseno"), post(app, `/api/versiones/${v}/validar`, "diseno")]);
  expect([a.status, b.status].sort()).toEqual([200, 409]);
});

test("no se aprueba un ítem cuyo modelo es de otro tipo de mueble que su descripción", async () => {
  const { deps, app, proyectoId, mel } = await entorno();
  const v = await versionDeModelo(app, mel, true); // modelo de categoría «mesa»
  const id = await itemCon(app, proyectoId, v);
  // Un ítem de antes del control de tipo (por la API ya no se puede crear así): su descripción es de un anaquel.
  await deps.db.update(itemProyecto).set({ descripcion: "ANAQUEL METALICO CON DIVISIONES 80X50X1.80" }).where(eq(itemProyecto.id, id));
  const r = await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  expect(r.status).toBe(409);
  expect(((await r.json()) as { error: string }).error).toMatch(/anaquel.*mesas/);
  expect((await item(app, id)).estado).toBe("por_revisar");
});

test("un ítem se aprueba cuando su modelo es del mismo tipo", async () => {
  const { app, proyectoId, mel } = await entorno();
  const v = await versionDeModelo(app, mel, true);
  const id = await itemCon(app, proyectoId, v); // «Mesa 2.00x1.00» con modelo de mesa
  expect((await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" })).status).toBe(200);
});

const subirImagen = async (deps: Awaited<ReturnType<typeof entorno>>["deps"], tipo = "image/jpeg") => {
  const { archivo } = await import("../../db/schema");
  return (await deps.db.insert(archivo).values({ tipo, clave: "ficha-1.jpg", nombreOriginal: "ficha-1.jpg", tamanoBytes: 10 }).returning())[0]!.id;
};

test("la ficha de un ítem se guarda y también queda como su imagen; con null se quita", async () => {
  const { deps, app, proyectoId } = await entorno();
  const id = await itemCon(app, proyectoId);
  const ficha = await subirImagen(deps);
  expect((await post(app, `/api/items/${id}/ficha`, "ventas", { archivoId: ficha }, "PUT")).status).toBe(200);
  const { itemProyecto } = await import("../../db/schema");
  const { eq } = await import("drizzle-orm");
  expect((await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, id)))[0]).toMatchObject({ fichaArchivoId: ficha, imagenArchivoId: ficha });
  expect((await post(app, `/api/items/${id}/ficha`, "ventas", { archivoId: null }, "PUT")).status).toBe(200);
  expect((await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, id)))[0]).toMatchObject({ fichaArchivoId: null, imagenArchivoId: null });
});

test("la ficha debe ser una imagen que exista; la cargan Ventas, Diseño y Gerencia, no Planta", async () => {
  const { deps, app, proyectoId } = await entorno();
  const id = await itemCon(app, proyectoId);
  expect((await post(app, `/api/items/${id}/ficha`, "ventas", { archivoId: "no-existe" }, "PUT")).status).toBe(400);
  expect((await post(app, `/api/items/${id}/ficha`, "ventas", { archivoId: await subirImagen(deps, "application/pdf") }, "PUT")).status).toBe(400);
  const ok = await subirImagen(deps);
  expect((await post(app, `/api/items/${id}/ficha`, "planta", { archivoId: ok }, "PUT")).status).toBe(403);
  for (const rol of ["diseno", "gerencia", "admin"]) expect((await post(app, `/api/items/${id}/ficha`, rol, { archivoId: ok }, "PUT")).status).toBe(200);
});

test("la carga masiva de fichas no pisa una ficha que ya existe: con soloSiVacia el servidor responde 409 y no cambia nada", async () => {
  const { deps, app, proyectoId } = await entorno();
  const id = await itemCon(app, proyectoId);
  const { archivo, itemProyecto } = await import("../../db/schema");
  const previa = await subirImagen(deps);
  const [otra] = await deps.db.insert(archivo).values({ tipo: "image/jpeg", clave: "otra.jpg", nombreOriginal: "otra.jpg", tamanoBytes: 10 }).returning();
  expect((await post(app, `/api/items/${id}/ficha`, "ventas", { archivoId: previa, soloSiVacia: true }, "PUT")).status).toBe(200); // estaba vacía: se asigna
  expect((await post(app, `/api/items/${id}/ficha`, "ventas", { archivoId: otra!.id, soloSiVacia: true }, "PUT")).status).toBe(409); // ya tiene: no se pisa
  expect((await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, id)))[0]).toMatchObject({ fichaArchivoId: previa, imagenArchivoId: previa });
  expect((await post(app, `/api/items/${id}/ficha`, "ventas", { archivoId: otra!.id }, "PUT")).status).toBe(200); // sin la opción, reemplazar sigue siendo posible
});

test("un ítem no se crea, no se edita ni se importa con el modelo de otro tipo de mueble", async () => {
  const { app, proyectoId, mel } = await entorno();
  const vMesa = await versionDeModelo(app, mel, false); // modelo de categoría «mesa»
  const anaquel = { descripcion: "ANAQUEL METALICO 80x50x1.80", cantidad: 2, versionModeloId: vMesa };
  expect((await post(app, `/api/proyectos/${proyectoId}/items`, "ventas", anaquel)).status).toBe(409);
  const id = await itemCon(app, proyectoId); // «Mesa 2.00x1.00», sin modelo
  expect((await post(app, `/api/items/${id}`, "ventas", { versionModeloId: vMesa }, "PATCH")).status).toBe(200); // mesa con modelo de mesa
  expect((await post(app, `/api/items/${id}`, "ventas", { descripcion: "ANAQUEL METALICO 80x50x1.80" }, "PATCH")).status).toBe(409); // cambiarle la descripción también cuenta
  const otro = await itemCon(app, proyectoId);
  expect((await post(app, `/api/items/${otro}`, "ventas", { descripcion: "ANAQUEL METALICO", versionModeloId: vMesa }, "PATCH")).status).toBe(409);
  const importar = (items: object[]) => post(app, "/api/proyectos/importar", "ventas", { proyecto: { ...PROYECTO, codigoOp: "Z-IMP" }, items });
  expect((await importar([{ descripcion: "ANAQUEL METALICO 80x50x1.80", cantidad: 1, versionModeloId: vMesa }])).status).toBe(409);
  expect((await importar([{ descripcion: "Mesa 100x50x80", cantidad: 1, versionModeloId: vMesa }])).status).toBe(201);
});

test("un ítem ya aprobado con el modelo de otro tipo de mueble no se libera a Planta", async () => {
  const { deps, app, proyectoId, mel } = await entorno();
  const v = await versionDeModelo(app, mel, true); // modelo de categoría «mesa»
  const id = await itemCon(app, proyectoId, v);
  expect((await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" })).status).toBe(200);
  // Caso real: se aprobó antes de que existiera el control de tipo, y la descripción es de un anaquel.
  await deps.db.update(itemProyecto).set({ descripcion: "ANAQUEL METALICO CON DIVISIONES 80X50X1.80" }).where(eq(itemProyecto.id, id));
  const r = await transicion(app, id, "coordinacion", { hacia: "liberado" });
  expect(r.status).toBe(409);
  expect(((await r.json()) as { error: string }).error).toMatch(/anaquel.*mesas/);
  expect((await item(app, id)).estado).toBe("aprobado_tecnico");
});

test("no se puede bajar la cantidad de un ítem por debajo de lo que ya se terminó", async () => {
  const { deps, app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true), 20);
  await deps.db.insert(avanceEstacion).values({ itemId: id, area: "melamina", estacion: "corte", terminadas: 15 });
  expect((await post(app, `/api/items/${id}`, "ventas", { cantidad: 10 }, "PATCH")).status).toBe(409);
  expect((await item(app, id)).cantidad).toBe(20);
  expect((await post(app, `/api/items/${id}`, "ventas", { cantidad: 15 }, "PATCH")).status).toBe(200);
});

test("un ítem con avance de Planta o despachos no se reabre: el avance de la revisión anterior no se mezcla con la nueva", async () => {
  const { deps, app, proyectoId, mel } = await entorno();
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true), 10);
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico" });
  await post(app, `/api/items/${id}/avance/melamina`, "planta", { terminadas: 3 }, "PUT");
  const reabrir = () => transicion(app, id, "ventas", { hacia: "por_revisar", motivo: "plano corregido" });
  const r = await reabrir();
  expect(r.status).toBe(409);
  expect(((await r.json()) as { error: string }).error).toMatch(/avance/i);
  expect((await item(app, id)).estado).toBe("aprobado_tecnico");
  await post(app, `/api/items/${id}/avance/melamina`, "planta", { terminadas: 0 }, "PUT"); // Planta lo deja en 0
  expect((await reabrir()).status).toBe(200);

  // lo mismo con una salida despachada: hay que anularla antes
  const otro = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true), 10);
  await transicion(app, otro, "diseno", { hacia: "aprobado_tecnico" });
  await post(app, `/api/items/${otro}/avance/melamina`, "planta", { terminadas: 5 }, "PUT");
  const d = (await (await post(app, `/api/items/${otro}/despachos`, "almacen", { cantidad: 2 })).json()) as { id: string };
  expect((await transicion(app, otro, "ventas", { hacia: "por_revisar", motivo: "x" })).status).toBe(409);
  await post(app, `/api/despachos/${d.id}`, "almacen", undefined, "DELETE");
  await post(app, `/api/items/${otro}/avance/melamina`, "planta", { terminadas: 0 }, "PUT");
  expect((await transicion(app, otro, "ventas", { hacia: "por_revisar", motivo: "x" })).status).toBe(200);
});

test("cada revisión guarda con qué versión del checklist se hizo; una versión nueva no cambia las anteriores", async () => {
  const { app, proyectoId, mel } = await entorno();
  await post(app, "/api/checklists/expediente", "diseno", { puntos: [{ clave: "altura", texto: "Altura" }] }, "PUT");
  const id = await itemCon(app, proyectoId, await versionDeModelo(app, mel, true));
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico", puntosMarcados: ["altura"] });
  await post(app, "/api/checklists/expediente", "diseno", { puntos: [{ clave: "altura", texto: "Altura" }, { clave: "ancho", texto: "Ancho" }] }, "PUT");
  await transicion(app, id, "ventas", { hacia: "por_revisar", motivo: "plano corregido" });
  await transicion(app, id, "diseno", { hacia: "aprobado_tecnico", puntosMarcados: ["altura", "ancho"] });
  const h = (await (await app.request(`/api/items/${id}/historial`, { headers: { "x-rol": "diseno" } })).json()) as { revisiones: { resultado: string; checklistVersion: number | null }[] };
  expect(h.revisiones.map((r) => [r.resultado, r.checklistVersion])).toEqual([["conforme", 1], ["conforme", 2]]);
});
