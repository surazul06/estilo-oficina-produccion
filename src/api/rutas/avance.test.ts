import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { eq } from "drizzle-orm";
import { archivo, itemProyecto, material } from "../../db/schema";
import type { Config } from "../tipos";

type App = ReturnType<typeof crearApp>;
const llamar = (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));
const leer = async <T>(app: App, ruta: string, rol = "planta") => (await app.request(ruta, { headers: { "x-rol": rol } })).json() as Promise<T>;
const DIA = 24 * 60 * 60 * 1000;

interface Avance {
  general: { porcentaje: number | null; itemsContados: number; itemsSinAprobar: number };
  tiempo: { fechaEntrega: string | null; diasRestantes: number | null; horasRestantes: number | null; areasSinEstimar: number };
  items: {
    itemId: string; descripcion: string; cantidad: number; aprobado: boolean; porcentaje: number; modeloNombre: string | null; imagenUrl: string | null;
    areas: { area: string; estado: string; terminadas: number; cantidad: number; horasEstimadas: number | null; estaciones: { estacion: string; terminadas: number }[] }[];
    tipo: string; areasModelo: string[]; aviso: string | null;
    necesidades: { materialId: string; materialNombre: string; estado: string; imagenUrl: string | null; color: string | null }[];
  }[];
}

async function entorno(config: Partial<Config> = {}) {
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30, ...config } });
  const app = crearApp(deps);
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const [tubo] = await deps.db.insert(material).values({ nombre: "Tubo 1 pulgada", tipo: "tubo", unidadCompra: "barra", unidadConsumo: "m", factorConversion: 6 }).returning();
  const [reg] = await deps.db.insert(material).values({ nombre: "Regatón", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 }).returning();

  const crearVersion = async (codigo: string, piezas: object[], accesorios: object[] = []) => {
    const m = ((await (await llamar(app, "/api/modelos", "diseno", { codigo, nombre: `Modelo ${codigo}`, categoria: "mesa" })).json()) as { id: string }).id;
    const v = ((await (await llamar(app, `/api/modelos/${m}/versiones`, "diseno", {})).json()) as { id: string }).id;
    await llamar(app, `/api/versiones/${v}/despiece`, "diseno", { piezas, accesorios }, "PUT");
    await llamar(app, `/api/versiones/${v}/validar`, "diseno");
    return { m, v };
  };
  // Mesa con melamina, metal (sin estimar) y un accesorio; y una tabla solo de melamina.
  const mesa = await crearVersion("MESA", [
    { nombre: "Tablero", area: "melamina", materialId: mel!.id, largoMm: 1200, anchoMm: 600, cantidadPorUnidad: 1, claveColor: "melamina" },
    { nombre: "Pata", area: "metal", materialId: tubo!.id, consumoPorUnidad: 2.4, cantidadPorUnidad: 4, claveColor: "metal" },
  ], [{ materialId: reg!.id, cantidadPorUnidad: 4, area: "metal", claveColor: "regaton" }]);
  const tabla = await crearVersion("TABLA", [
    { nombre: "Tabla", area: "melamina", materialId: mel!.id, largoMm: 800, anchoMm: 400, cantidadPorUnidad: 1, claveColor: "melamina" },
  ]);

  const proyectoId = ((await (await llamar(app, "/api/proyectos", "ventas", { nombre: "Colegio", cliente: "Cliente", normaAplicable: "expediente" })).json()) as { id: string }).id;
  const nuevoItem = async (version: { v: string }, cantidad: number, aprobar = true) => {
    const id = ((await (await llamar(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Mueble", cantidad, versionModeloId: version.v, colores: { melamina: "Haya", metal: "Negro", regaton: "Negro" } })).json()) as { id: string }).id;
    if (aprobar) await llamar(app, `/api/items/${id}/transicion`, "diseno", { hacia: "aprobado_tecnico" });
    return id;
  };
  const imagen = async (clave = "foto.jpg", tipo = "image/jpeg") =>
    (await deps.db.insert(archivo).values({ tipo, clave, nombreOriginal: clave, tamanoBytes: 10 }).returning())[0]!.id;
  return { deps, app, proyectoId, mel: mel!.id, tubo: tubo!.id, reg: reg!.id, mesa, tabla, nuevoItem, imagen };
}
const avanceDe = (app: App, id: string) => leer<Avance>(app, `/api/proyectos/${id}/avance`);

test("Planta marca un área terminada y el ítem avanza (una de dos áreas = 50 %)", async () => {
  const { app, proyectoId, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 10);
  expect((await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { terminadas: 10 }, "PUT")).status).toBe(200);
  const a = await avanceDe(app, proyectoId);
  expect(a.items[0]!.porcentaje).toBe(50);
  expect(a.items[0]!.areas.map((x) => [x.area, x.estado])).toEqual([["melamina", "terminado"], ["metal", "pendiente"]]);
  expect(a.general).toEqual({ porcentaje: 50, itemsContados: 1, itemsSinAprobar: 0 });
});

test("Coordinación también puede marcar avance; Ventas no (403)", async () => {
  const { app, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 1);
  expect((await llamar(app, `/api/items/${item}/avance/metal`, "coordinacion", { terminadas: 0 }, "PUT")).status).toBe(200);
  expect((await llamar(app, `/api/items/${item}/avance/metal`, "ventas", { terminadas: 1 }, "PUT")).status).toBe(403);
});

test("no se registra avance de un ítem que no está aprobado (409)", async () => {
  const { app, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 1, false);
  expect((await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { terminadas: 1 }, "PUT")).status).toBe(409);
});

test("con la liberación activa solo se registra avance de ítems liberados", async () => {
  const { app, mesa, nuevoItem } = await entorno({ liberacionActiva: true });
  const item = await nuevoItem(mesa, 1);
  expect((await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { terminadas: 1 }, "PUT")).status).toBe(409);
  await llamar(app, `/api/items/${item}/transicion`, "coordinacion", { hacia: "liberado" });
  expect((await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { terminadas: 1 }, "PUT")).status).toBe(200);
});

test("un área inexistente o que el ítem no tiene se rechaza (400)", async () => {
  const { app, tabla, nuevoItem } = await entorno();
  const item = await nuevoItem(tabla, 1); // solo melamina
  expect((await llamar(app, `/api/items/${item}/avance/pintura`, "planta", { terminadas: 1 }, "PUT")).status).toBe(400);
  expect((await llamar(app, `/api/items/${item}/avance/metal`, "planta", { terminadas: 1 }, "PUT")).status).toBe(400);
});

test("unidades terminadas inválidas se rechazan (400): de más, negativas, con decimales o sin datos", async () => {
  const { app, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 3);
  for (const cuerpo of [{ terminadas: 4 }, { terminadas: -1 }, { terminadas: 1.5 }, { terminadas: "casi" }, {}]) {
    expect((await llamar(app, `/api/items/${item}/avance/melamina`, "planta", cuerpo, "PUT")).status).toBe(400);
  }
});

test("el avance se mide por unidades: 12 de 20 en melamina y nada en metal es 30 %", async () => {
  const { app, proyectoId, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 20);
  await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { terminadas: 12 }, "PUT");
  const a = await avanceDe(app, proyectoId);
  expect(a.items[0]!.porcentaje).toBe(30);
  expect(a.items[0]!.areas.map((x) => [x.area, x.estado, x.terminadas, x.cantidad])).toEqual([["melamina", "en_proceso", 12, 20], ["metal", "pendiente", 0, 20]]);
  await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { horasEstimadas: 5 }, "PUT"); // cambiar horas no borra las unidades
  expect((await avanceDe(app, proyectoId)).items[0]!.areas[0]!.terminadas).toBe(12);
});

test("cada ítem trae su tipo de mueble y las áreas de su modelo (aunque aún no esté aprobado)", async () => {
  const { app, proyectoId, mesa, tabla, nuevoItem } = await entorno();
  await nuevoItem(mesa, 2, false);
  await nuevoItem(tabla, 1, false);
  const items = (await avanceDe(app, proyectoId)).items;
  expect(items.find((i) => i.areasModelo.includes("metal"))).toMatchObject({ tipo: "mesa", areasModelo: ["melamina", "metal"], aviso: null });
  expect(items.find((i) => !i.areasModelo.includes("metal"))).toMatchObject({ tipo: "mesa", areasModelo: ["melamina"] });
});

test("avisa cuando la descripción de la OP habla de metal y el modelo solo tiene melamina", async () => {
  const { app, proyectoId, tabla } = await entorno();
  await llamar(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "MESA METALICA CON DIVISIONES 80X50X1.80", cantidad: 6, versionModeloId: tabla.v });
  const [item] = (await avanceDe(app, proyectoId)).items;
  expect(item).toMatchObject({ tipo: "mesa", areasModelo: ["melamina"] });
  expect(item!.aviso).toMatch(/metal/i);
});

test("el avance general se pondera por cantidad y avisa los ítems sin aprobar", async () => {
  const { app, proyectoId, mesa, tabla, nuevoItem } = await entorno();
  const grande = await nuevoItem(mesa, 9);
  const chico = await nuevoItem(tabla, 1);
  await nuevoItem(mesa, 5, false);
  await llamar(app, `/api/items/${chico}/avance/melamina`, "planta", { terminadas: 1 }, "PUT");
  void grande;
  const a = await avanceDe(app, proyectoId);
  expect(a.general).toEqual({ porcentaje: 10, itemsContados: 2, itemsSinAprobar: 1 }); // (9×0 + 1×100) / 10
});

test("un proyecto sin ítems aprobados no inventa porcentaje (null)", async () => {
  const { app, proyectoId, mesa, nuevoItem } = await entorno();
  await nuevoItem(mesa, 3, false);
  expect((await avanceDe(app, proyectoId)).general.porcentaje).toBeNull();
});

test("la entrega: fecha manual, días restantes y horas solo de lo cargado; el resto 'sin estimar'", async () => {
  const { app, proyectoId, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 1);
  const hoyLima = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10); // el día de hoy en Perú
  const fecha = new Date(Date.parse(hoyLima) + 10 * DIA).toISOString().slice(0, 10); // 10 días después, como lo manda un campo de fecha
  expect((await llamar(app, `/api/proyectos/${proyectoId}`, "coordinacion", { fechaDespacho: fecha }, "PATCH")).status).toBe(200);
  await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { horasEstimadas: 8 }, "PUT");
  const t = (await avanceDe(app, proyectoId)).tiempo;
  expect(t.horasRestantes).toBe(8);
  expect(t.areasSinEstimar).toBe(1); // metal sin horas
  expect(t.diasRestantes).toBe(10);
});

test("sin ninguna hora cargada no hay horas restantes (null, no 0)", async () => {
  const { app, proyectoId, mesa, nuevoItem } = await entorno();
  await nuevoItem(mesa, 1);
  const t = (await avanceDe(app, proyectoId)).tiempo;
  expect(t.horasRestantes).toBeNull();
  expect(t.fechaEntrega).toBeNull();
});

test("solo Ventas, Coordinación y Gerencia cambian la fecha de entrega", async () => {
  const { app, proyectoId } = await entorno();
  const f = new Date(Date.now() + DIA).toISOString();
  expect((await llamar(app, `/api/proyectos/${proyectoId}`, "planta", { fechaDespacho: f }, "PATCH")).status).toBe(403);
  expect((await llamar(app, `/api/proyectos/${proyectoId}`, "ventas", { fechaDespacho: f }, "PATCH")).status).toBe(200);
  expect((await llamar(app, `/api/proyectos/${proyectoId}`, "ventas", { fechaDespacho: null }, "PATCH")).status).toBe(200);
});

test("qué falta por ítem: sin stock registrado dice 'sin_dato_stock'; con stock suficiente dice 'hay'", async () => {
  const { app, proyectoId, mel, mesa, nuevoItem } = await entorno();
  await nuevoItem(mesa, 1);
  let n = (await avanceDe(app, proyectoId)).items[0]!.necesidades;
  expect(n.find((x) => x.materialId === mel)!.estado).toBe("sin_dato_stock");
  await llamar(app, `/api/materiales/${mel}/stock`, "almacen", { color: "Haya", cantidad: 50 }, "PUT");
  n = (await avanceDe(app, proyectoId)).items[0]!.necesidades;
  expect(n.find((x) => x.materialId === mel)).toMatchObject({ estado: "hay", materialNombre: "Melamina 18 mm", color: "Haya" });
});

test("el accesorio aparece en lo que falta, con su faltante contra el stock", async () => {
  const { app, proyectoId, reg, mesa, nuevoItem } = await entorno();
  await nuevoItem(mesa, 10); // 40 regatones
  await llamar(app, `/api/materiales/${reg}/stock`, "almacen", { color: "Negro", cantidad: 12 }, "PUT");
  const n = (await avanceDe(app, proyectoId)).items[0]!.necesidades.find((x) => x.materialId === reg)!;
  expect(n.estado).toBe("falta");
});

test("la foto del modelo se guarda y sale en la lista, en el modelo y en el avance del ítem", async () => {
  const { app, proyectoId, mesa, nuevoItem, imagen } = await entorno();
  const foto = await imagen("mesa.jpg");
  expect((await llamar(app, `/api/modelos/${mesa.m}/imagen`, "diseno", { archivoId: foto }, "PUT")).status).toBe(200);
  const lista = await leer<{ id: string; imagenUrl: string | null }[]>(app, "/api/modelos");
  expect(lista.find((m) => m.id === mesa.m)!.imagenUrl).toBe("https://almacen.falso/mesa.jpg");
  expect((await leer<{ imagenUrl: string | null }>(app, `/api/modelos/${mesa.m}`)).imagenUrl).toBe("https://almacen.falso/mesa.jpg");
  await nuevoItem(mesa, 1);
  expect((await avanceDe(app, proyectoId)).items[0]).toMatchObject({ modeloNombre: "Modelo MESA", imagenUrl: "https://almacen.falso/mesa.jpg" });
});

test("si el modelo es de otro tipo de mueble, no se muestra su foto: sale la ficha del propio ítem", async () => {
  const { deps, app, proyectoId, mesa, imagen } = await entorno();
  await llamar(app, `/api/modelos/${mesa.m}/imagen`, "diseno", { archivoId: await imagen("mesa.jpg") }, "PUT");
  const id = ((await (await llamar(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Mesa 80X50X1.80", cantidad: 6, versionModeloId: mesa.v, colores: {} })).json()) as { id: string }).id;
  await deps.db.update(itemProyecto).set({ descripcion: "ANAQUEL METALICO 80X50X1.80" }).where(eq(itemProyecto.id, id)); // un ítem de antes del control: por la API ya no se puede crear así
  expect((await avanceDe(app, proyectoId)).items[0]!.imagenUrl).toBe(null); // antes salía la foto de la mesa
  await llamar(app, `/api/items/${id}/ficha`, "ventas", { archivoId: await imagen("ficha-item-7.jpg") }, "PUT");
  expect((await avanceDe(app, proyectoId)).items[0]!.imagenUrl).toBe("https://almacen.falso/ficha-item-7.jpg");
});

test("la foto del modelo debe ser una imagen: un PDF se rechaza (400); solo Diseño la cambia (403)", async () => {
  const { app, mesa, imagen } = await entorno();
  const pdf = await imagen("plano.pdf", "application/pdf");
  expect((await llamar(app, `/api/modelos/${mesa.m}/imagen`, "diseno", { archivoId: pdf }, "PUT")).status).toBe(400);
  const foto = await imagen("mesa.png", "image/png");
  expect((await llamar(app, `/api/modelos/${mesa.m}/imagen`, "ventas", { archivoId: foto }, "PUT")).status).toBe(403);
  expect((await llamar(app, `/api/modelos/${mesa.m}/imagen`, "diseno", { archivoId: "no-existe" }, "PUT")).status).toBe(400);
});

test("la foto del modelo se puede quitar con null", async () => {
  const { app, mesa, imagen } = await entorno();
  await llamar(app, `/api/modelos/${mesa.m}/imagen`, "diseno", { archivoId: await imagen() }, "PUT");
  await llamar(app, `/api/modelos/${mesa.m}/imagen`, "diseno", { archivoId: null }, "PUT");
  expect((await leer<{ imagenUrl: string | null }>(app, `/api/modelos/${mesa.m}`)).imagenUrl).toBeNull();
});

test("Almacén guarda la foto de un material o accesorio y sale en la lista y en lo que falta del ítem", async () => {
  const { app, proyectoId, reg, mesa, nuevoItem, imagen } = await entorno();
  const foto = await imagen("regaton.webp", "image/webp");
  expect((await llamar(app, `/api/materiales/${reg}/imagen`, "almacen", { archivoId: foto }, "PUT")).status).toBe(200);
  expect((await llamar(app, `/api/materiales/${reg}/imagen`, "diseno", { archivoId: foto }, "PUT")).status).toBe(403);
  const lista = await leer<{ id: string; imagenUrl: string | null }[]>(app, "/api/materiales");
  expect(lista.find((m) => m.id === reg)!.imagenUrl).toBe("https://almacen.falso/regaton.webp");
  await nuevoItem(mesa, 1);
  expect((await avanceDe(app, proyectoId)).items[0]!.necesidades.find((x) => x.materialId === reg)!.imagenUrl).toBe("https://almacen.falso/regaton.webp");
});

const porEstacion = (app: App, item: string, area: string, estacion: string, rol: string | null, terminadas: unknown) =>
  llamar(app, `/api/items/${item}/avance/${area}/${estacion}`, rol, { terminadas }, "PUT");

test("Planta anota unidades por estación y el avance del ítem es el promedio de sus estaciones", async () => {
  const { app, proyectoId, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 10); // melamina (4 estaciones) y metal (4 estaciones)
  expect((await porEstacion(app, item, "melamina", "corte", "planta", 10)).status).toBe(200);
  expect((await porEstacion(app, item, "melamina", "canteado", "planta", 5)).status).toBe(200);
  const a = (await avanceDe(app, proyectoId)).items[0]!;
  const mel = a.areas.find((x) => x.area === "melamina")!;
  expect(mel.estaciones).toEqual([{ estacion: "corte", terminadas: 10 }, { estacion: "canteado", terminadas: 5 }, { estacion: "taladrado", terminadas: 0 }, { estacion: "armado", terminadas: 0 }]);
  expect(mel).toMatchObject({ estado: "en_proceso", terminadas: 0 }); // ninguna unidad llegó a armado
  expect(a.areas.find((x) => x.area === "metal")!.estaciones.map((e) => e.estacion)).toEqual(["corte", "soldadura", "pintura", "armado"]);
  expect(a.porcentaje).toBe(19); // melamina (10+5+0+0)/4/10 = 37,5 %; metal 0 %; promedio 18,75 %
});

test("el área queda terminada cuando todas sus estaciones llegan a la cantidad", async () => {
  const { app, proyectoId, tabla, nuevoItem } = await entorno();
  const item = await nuevoItem(tabla, 4); // solo melamina
  for (const e of ["corte", "canteado", "taladrado", "armado"]) await porEstacion(app, item, "melamina", e, "planta", 4);
  const a = (await avanceDe(app, proyectoId)).items[0]!;
  expect(a.areas[0]).toMatchObject({ estado: "terminado", terminadas: 4 });
  expect(a.porcentaje).toBe(100);
});

test("marcar toda el área de una vez pone todas sus estaciones en esa cantidad", async () => {
  const { app, proyectoId, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 10);
  await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { terminadas: 10 }, "PUT");
  const mel = (await avanceDe(app, proyectoId)).items[0]!.areas.find((x) => x.area === "melamina")!;
  expect(mel.estaciones.every((e) => e.terminadas === 10)).toBe(true);
  expect(mel.estado).toBe("terminado");
});

test("una estación que el área no tiene, unidades de más o un ítem sin aprobar se rechazan", async () => {
  const { app, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 10);
  expect((await porEstacion(app, item, "melamina", "pintura", "planta", 1)).status).toBe(400); // pintura es de metal
  expect((await porEstacion(app, item, "metal", "corte", "planta", 1)).status).toBe(200);
  expect((await porEstacion(app, item, "melamina", "corte", "planta", 11)).status).toBe(400);
  expect((await porEstacion(app, item, "melamina", "corte", "planta", -1)).status).toBe(400);
  expect((await porEstacion(app, item, "melamina", "corte", "planta", "casi")).status).toBe(400);
  const sinAprobar = await nuevoItem(mesa, 1, false);
  expect((await porEstacion(app, sinAprobar, "melamina", "corte", "planta", 1)).status).toBe(409);
});

test("solo Planta y Coordinación anotan por estación", async () => {
  const { app, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 10);
  expect((await porEstacion(app, item, "melamina", "corte", "coordinacion", 1)).status).toBe(200);
  expect((await porEstacion(app, item, "melamina", "corte", "ventas", 1)).status).toBe(403);
  expect((await porEstacion(app, item, "melamina", "corte", null, 1)).status).toBe(401);
});

test("las horas estimadas siguen siendo por área y no tocan las estaciones", async () => {
  const { app, proyectoId, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 10);
  await porEstacion(app, item, "melamina", "corte", "planta", 7);
  await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { horasEstimadas: 8 }, "PUT");
  const mel = (await avanceDe(app, proyectoId)).items[0]!.areas.find((x) => x.area === "melamina")!;
  expect(mel.horasEstimadas).toBe(8);
  expect(mel.estaciones[0]!.terminadas).toBe(7);
});

test("el aviso del ítem dice cuando el modelo es de otro tipo de mueble", async () => {
  const { deps, app, proyectoId, mesa } = await entorno();
  await llamar(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Mesa 80X50X1.80", cantidad: 6, versionModeloId: mesa.v });
  await deps.db.update(itemProyecto).set({ descripcion: "ANAQUEL METALICO CON DIVISIONES 80X50X1.80" }); // un ítem de antes del control de tipo
  const [item] = (await avanceDe(app, proyectoId)).items;
  expect(item!.aviso).toMatch(/anaquel/);
  expect(item!.aviso).toMatch(/mesas/);
});

test("lo terminado no puede quedar por debajo de lo que ya se despachó (409), ni por estación ni por área", async () => {
  const { app, tabla, nuevoItem } = await entorno();
  const item = await nuevoItem(tabla, 4);
  await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { terminadas: 4 }, "PUT");
  expect((await llamar(app, `/api/items/${item}/despachos`, "almacen", { cantidad: 3 })).status).toBe(201);
  expect((await porEstacion(app, item, "melamina", "armado", "planta", 2)).status).toBe(409);
  expect((await llamar(app, `/api/items/${item}/avance/melamina`, "planta", { terminadas: 2 }, "PUT")).status).toBe(409);
  const mel = (await leer<Avance>(app, `/api/proyectos/${(await leer<{ proyectoId: string }>(app, `/api/items/${item}`)).proyectoId}/avance`)).items[0]!.areas[0]!;
  expect(mel.estaciones.every((e) => e.terminadas === 4)).toBe(true); // no se tocó nada
  expect((await porEstacion(app, item, "melamina", "armado", "planta", 3)).status).toBe(200);
});

test("una estación no puede tener más unidades que la anterior ni menos que la siguiente", async () => {
  const { app, mesa, nuevoItem } = await entorno();
  const item = await nuevoItem(mesa, 10);
  expect((await porEstacion(app, item, "melamina", "corte", "planta", 5)).status).toBe(200);
  expect((await porEstacion(app, item, "melamina", "canteado", "planta", 6)).status).toBe(409); // más que el corte
  expect((await porEstacion(app, item, "melamina", "canteado", "planta", 5)).status).toBe(200);
  expect((await porEstacion(app, item, "melamina", "corte", "planta", 4)).status).toBe(409); // menos que el canteado
  expect((await porEstacion(app, item, "melamina", "corte", "planta", 8)).status).toBe(200); // más corte sí
});
