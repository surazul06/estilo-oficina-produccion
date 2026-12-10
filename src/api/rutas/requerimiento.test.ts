import { test, expect } from "bun:test";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { eq } from "drizzle-orm";
import { itemProyecto, material, stock, archivo, proyecto } from "../../db/schema";
import type { Config } from "../tipos";

type App = ReturnType<typeof crearApp>;
const post = (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));
const leer = async <T>(app: App, ruta: string, rol = "planta") => (await app.request(ruta, { headers: { "x-rol": rol } })).json() as Promise<T>;

// Cajonera de los ejemplos de Planta: 8 piezas de melamina por unidad, 21 unidades → 45.4 m².
const PIEZAS_MEL = [
  ["Techo", 400, 450, 1], ["Piso", 400, 430, 1], ["Patas", 554, 430, 2], ["Respaldo", 554, 364, 1],
  ["Tapas", 394, 182, 3], ["LC 400", 400, 140, 6], ["LC 301", 301, 140, 6], ["FC", 363, 301, 3],
] as const;

async function entorno(config: Partial<Config> = {}) {
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30, ...config } });
  const app = crearApp(deps);
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246, merma: 0, planchaLargoMm: 2440, planchaAnchoMm: 2150 }).returning();
  const [tubo] = await deps.db.insert(material).values({ nombre: "Tubo 1 pulgada", tipo: "tubo", unidadCompra: "barra", unidadConsumo: "m", factorConversion: 6 }).returning();
  const [reg] = await deps.db.insert(material).values({ nombre: "Regatón", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 }).returning();

  const m = ((await (await post(app, "/api/modelos", "diseno", { codigo: "CAJ-3", nombre: "Cajonera 3 cajones", categoria: "cajonera" })).json()) as { id: string }).id;
  const v = ((await (await post(app, `/api/modelos/${m}/versiones`, "diseno", {})).json()) as { id: string }).id;
  await post(app, `/api/versiones/${v}/despiece`, "diseno", {
    piezas: [
      ...PIEZAS_MEL.map(([nombre, largoMm, anchoMm, cantidadPorUnidad]) => ({ nombre, area: "melamina", materialId: mel!.id, largoMm, anchoMm, cantidadPorUnidad, claveColor: "melamina" })),
      { nombre: "Estructura", area: "metal", materialId: tubo!.id, consumoPorUnidad: 2.4, cantidadPorUnidad: 4, claveColor: "metal" },
      { nombre: "Asiento polipropileno", area: "tercero", cantidadPorUnidad: 1 },
    ],
    accesorios: [{ materialId: reg!.id, cantidadPorUnidad: 4, area: "metal", claveColor: "regaton" }],
  }, "PUT");
  await post(app, `/api/versiones/${v}/validar`, "diseno");

  const proyectoId = ((await (await post(app, "/api/proyectos", "ventas", { nombre: "JRM Cajoneras", cliente: "JRM", normaAplicable: "expediente" })).json()) as { id: string }).id;
  const nuevoItem = async (cantidad: number, aprobar: boolean, colores: object = { melamina: "panela" }) => {
    const id = ((await (await post(app, `/api/proyectos/${proyectoId}/items`, "ventas", { descripcion: "Cajonera", cantidad, versionModeloId: v, colores })).json()) as { id: string }).id;
    if (aprobar) await post(app, `/api/items/${id}/transicion`, "diseno", { hacia: "aprobado_tecnico" });
    return id;
  };
  return { deps, app, proyectoId, mel: mel!.id, tubo: tubo!.id, reg: reg!.id, v, nuevoItem };
}
type Req = { lineas: { materialId: string; color: string | null; estimado: number; requerido: number; origenDato: string; faltante: number | null; stock: number | null; aviso: string | null }[]; pedidosTerceros: { descripcion: string; cantidad: number }[] };

test("el requerimiento calcula 45.4 m² de melamina: 8.654 planchas estimadas", async () => {
  const { app, proyectoId, mel, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  const r = await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`);
  const l = r.lineas.find((x) => x.materialId === mel)!;
  expect(l.estimado).toBeCloseTo(8.654, 2);
  expect(l.color).toBe("panela");
});

test("accesorios por la cantidad del ítem y pedidos a terceros aparte", async () => {
  const { app, proyectoId, reg, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  const r = await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`);
  expect(r.lineas.find((x) => x.materialId === reg)!.requerido).toBe(84);
  expect(r.pedidosTerceros).toMatchObject([{ descripcion: "Asiento polipropileno", cantidad: 21 }]);
});

test("un ítem observado o por revisar no aparece en el requerimiento", async () => {
  const { app, proyectoId, nuevoItem } = await entorno();
  const id = await nuevoItem(21, false);
  await post(app, `/api/items/${id}/transicion`, "diseno", { hacia: "observado", observaciones: "medidas" });
  expect((await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`)).lineas).toEqual([]);
});

test("el requerimiento usa la versión congelada aunque el ítem apunte luego a otra", async () => {
  const { deps, app, proyectoId, mel, v, nuevoItem } = await entorno();
  const id = await nuevoItem(21, true);
  const otro = ((await (await post(app, `/api/modelos/${(await leer<{ id: string }[]>(app, "/api/modelos"))[0]!.id}/versiones`, "diseno", {})).json()) as { id: string }).id;
  await deps.db.update(itemProyecto).set({ versionModeloId: otro }).where((await import("drizzle-orm")).eq(itemProyecto.id, id));
  const r = await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`);
  expect(r.lineas.find((x) => x.materialId === mel)!.estimado).toBeCloseTo(8.654, 2);
  expect(v).not.toBe(otro);
});

test("planta registra el optimizado y manda sobre la estimación; se actualiza sin duplicar", async () => {
  const { app, proyectoId, mel, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  for (const cantidad of [9, 10]) await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad }, "PUT");
  const r = await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`);
  expect(r.lineas.filter((x) => x.materialId === mel).length).toBe(1);
  expect(r.lineas.find((x) => x.materialId === mel)).toMatchObject({ requerido: 10, origenDato: "optimizado" });
});

test("el aviso: 8 planchas por debajo del mínimo, 9 muy ajustado, 10 sin aviso; siempre 200", async () => {
  const { app, proyectoId, mel, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  const aviso = async (cantidad: number) => {
    const res = await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad }, "PUT");
    expect(res.status).toBe(200);
    return ((await res.json()) as { aviso: string | null }).aviso;
  };
  expect(await aviso(8)).toBe("por_debajo_del_minimo");
  expect(await aviso(9)).toBe("muy_ajustado");
  expect(await aviso(10)).toBe("ninguno");
  const l = (await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`)).lineas.find((x) => x.materialId === mel)!;
  expect(l.aviso).toBe("ninguno");
});

test("almacén no puede registrar el optimizado (403) y las entradas inválidas dan 400", async () => {
  const { app, proyectoId, mel } = await entorno();
  const ruta = `/api/proyectos/${proyectoId}/optimizado`;
  expect((await post(app, ruta, "almacen", { materialId: mel, color: null, cantidad: 9 }, "PUT")).status).toBe(403);
  expect((await post(app, ruta, "planta", { materialId: mel, color: null, cantidad: 0 }, "PUT")).status).toBe(400);
  expect((await post(app, ruta, "planta", { materialId: "no-existe", color: null, cantidad: 9 }, "PUT")).status).toBe(400);
  expect((await post(app, ruta, "planta", { materialId: mel, color: null, cantidad: 9, archivoId: "no-existe" }, "PUT")).status).toBe(400);
  expect((await post(app, "/api/proyectos/no-existe/optimizado", "planta", { materialId: mel, color: null, cantidad: 9 }, "PUT")).status).toBe(404);
});

test("el optimizado acepta el PDF del resultado como adjunto", async () => {
  const { deps, app, proyectoId, mel } = await entorno();
  const [a] = await deps.db.insert(archivo).values({ tipo: "application/pdf", clave: "x.pdf", nombreOriginal: "sketchcut.pdf", tamanoBytes: 10 }).returning();
  expect((await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad: 10, archivoId: a!.id }, "PUT")).status).toBe(200);
});

test("el stock se compara por color y marca el faltante", async () => {
  const { deps, app, proyectoId, mel, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad: 10 }, "PUT");
  await deps.db.insert(stock).values([{ materialId: mel, color: "panela", cantidad: 4 }, { materialId: mel, color: "otro", cantidad: 99 }]);
  const l = (await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`)).lineas.find((x) => x.materialId === mel)!;
  expect(l).toMatchObject({ stock: 4, faltante: 6 });
});

test("con la liberación inactiva, trabajo muestra los aprobados; activa, solo los liberados", async () => {
  for (const [liberacionActiva, esperado] of [[false, 8], [true, 0]] as const) {
    const { app, proyectoId, nuevoItem } = await entorno({ liberacionActiva });
    await nuevoItem(21, true);
    expect((await leer<unknown[]>(app, `/api/proyectos/${proyectoId}/trabajo?area=melamina`)).length).toBe(esperado);
  }
});

test("con la liberación activa, un ítem liberado sí aparece", async () => {
  const { app, proyectoId, nuevoItem } = await entorno({ liberacionActiva: true });
  const id = await nuevoItem(21, true);
  await post(app, `/api/items/${id}/transicion`, "coordinacion", { hacia: "liberado" });
  expect((await leer<unknown[]>(app, `/api/proyectos/${proyectoId}/trabajo?area=melamina`)).length).toBe(8);
});

test("trabajo por área: melamina lista sus 8 piezas y metal la estructura y los regatones; un área inválida → 400", async () => {
  const { app, proyectoId, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  const mel = await leer<{ descripcion: string; cantidadTotal: number }[]>(app, `/api/proyectos/${proyectoId}/trabajo?area=melamina`);
  const metal = await leer<{ descripcion: string; cantidadTotal: number }[]>(app, `/api/proyectos/${proyectoId}/trabajo?area=metal`);
  expect(mel.find((p) => p.descripcion === "Patas")!.cantidadTotal).toBe(42);
  expect(metal.map((p) => p.cantidadTotal).sort((a, b) => a - b)).toEqual([84, 84]);
  expect((await app.request(`/api/proyectos/${proyectoId}/trabajo?area=pintura`, { headers: { "x-rol": "planta" } })).status).toBe(400);
});

test("el resumen cuenta aprobados sobre el total, los materiales con faltante y trae el enlace de WhatsApp", async () => {
  const { deps, app, proyectoId, mel, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  await nuevoItem(5, false);
  await nuevoItem(5, false);
  await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad: 10 }, "PUT");
  await deps.db.insert(stock).values({ materialId: mel, color: "panela", cantidad: 4 });
  const r = await leer<{ itemsAprobados: number; itemsTotal: number; materialesConFaltante: number; whatsapp: string }>(app, `/api/proyectos/${proyectoId}/resumen`);
  expect(r).toMatchObject({ itemsAprobados: 1, itemsTotal: 3 });
  expect(r.materialesConFaltante).toBeGreaterThanOrEqual(1);
  expect(r.whatsapp).toMatch(/^https:\/\/wa\.me\/\?text=/);
});

test("un proyecto inexistente → 404 y sin sesión → 401", async () => {
  const { app } = await entorno();
  expect((await app.request("/api/proyectos/no-existe/requerimiento", { headers: { "x-rol": "planta" } })).status).toBe(404);
  expect((await app.request("/api/proyectos/no-existe/resumen")).status).toBe(401);
});

test("si se reabre y se vuelve a aprobar un ítem con más cantidad, el optimizado viejo no se aplica", async () => {
  const { app, proyectoId, mel, nuevoItem } = await entorno();
  const id = await nuevoItem(10, true);
  await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad: 3 }, "PUT");
  await Bun.sleep(5);
  await post(app, `/api/items/${id}/transicion`, "ventas", { hacia: "por_revisar", motivo: "la constructora pidió más" });
  await post(app, `/api/items/${id}`, "ventas", { cantidad: 100 }, "PATCH");
  await post(app, `/api/items/${id}/transicion`, "diseno", { hacia: "aprobado_tecnico" });
  const l = (await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`)).lineas.find((x) => x.materialId === mel)!;
  expect(l).toMatchObject({ origenDato: "estimado", optimizado: 3, optimizadoDesactualizado: true });
  expect(l.requerido).toBeGreaterThan(40);
});

test("un optimizado registrado después del último cambio de aprobación sigue vigente", async () => {
  const { app, proyectoId, mel, nuevoItem } = await entorno();
  const id = await nuevoItem(21, true);
  await Bun.sleep(5);
  await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad: 9 }, "PUT");
  await post(app, `/api/items/${id}/transicion`, "coordinacion", { hacia: "liberado" });
  const l = (await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`)).lineas.find((x) => x.materialId === mel)!;
  expect(l).toMatchObject({ origenDato: "optimizado", requerido: 9, optimizadoDesactualizado: false });
});

test("el optimizado de un material que ninguna pieza aprobada usa (barras de tubo) aparece en el requerimiento", async () => {
  const { app, proyectoId, tubo } = await entorno();
  await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: tubo, color: null, cantidad: 7 }, "PUT");
  const l = (await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`)).lineas.find((x) => x.materialId === tubo)!;
  expect(l).toMatchObject({ requerido: 7, estimado: 0, origenDato: "optimizado" });
});

test("el optimizado y el ítem con distinta mayúscula son la misma línea, y registrar de nuevo no duplica", async () => {
  const { app, proyectoId, mel, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "PANELA", cantidad: 9 }, "PUT");
  await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad: 10 }, "PUT");
  const lineas = (await leer<Req>(app, `/api/proyectos/${proyectoId}/requerimiento`)).lineas.filter((x) => x.materialId === mel);
  expect(lineas.length).toBe(1);
  expect(lineas[0]).toMatchObject({ requerido: 10, origenDato: "optimizado" });
});

test("el resumen no dice 'sin faltantes' cuando no hay stock cargado, y lo cuenta aparte", async () => {
  const { app, proyectoId, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  const r = await leer<{ materialesConFaltante: number; materialesSinDatoDeStock: number; whatsapp: string }>(app, `/api/proyectos/${proyectoId}/resumen`);
  expect(r.materialesConFaltante).toBe(0);
  expect(r.materialesSinDatoDeStock).toBeGreaterThanOrEqual(1);
  expect(decodeURIComponent(r.whatsapp)).not.toContain("Sin faltantes");
});

test("el resumen cuenta los optimizados que hay que revisar", async () => {
  const { app, proyectoId, mel, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad: 9 }, "PUT");
  const r = await leer<{ optimizadosPorRevisar: number }>(app, `/api/proyectos/${proyectoId}/resumen`);
  expect(r.optimizadosPorRevisar).toBe(1);
});

type LineaCom = Req["lineas"][number] & { comprometidoOtros: number; disponible: number | null };
async function conSegundoProyecto(e: Awaited<ReturnType<typeof entorno>>, aprobar = true) {
  // El primero se creó antes (sin esto, dos proyectos creados en el mismo milisegundo se desempatan por id).
  await e.deps.db.update(proyecto).set({ creadoEn: new Date(Date.now() - 60_000) }).where(eq(proyecto.id, e.proyectoId));
  const otro = ((await (await post(e.app, "/api/proyectos", "ventas", { nombre: "Segundo", cliente: "Otro", normaAplicable: "expediente" })).json()) as { id: string }).id;
  const id = ((await (await post(e.app, `/api/proyectos/${otro}/items`, "ventas", { descripcion: "Cajonera", cantidad: 21, versionModeloId: e.v, colores: { melamina: "panela" } })).json()) as { id: string }).id;
  if (aprobar) await post(e.app, `/api/items/${id}/transicion`, "diseno", { hacia: "aprobado_tecnico" });
  return otro;
}
const lineaMel = async (e: Awaited<ReturnType<typeof entorno>>, proyecto: string) =>
  (await leer<{ lineas: LineaCom[] }>(e.app, `/api/proyectos/${proyecto}/requerimiento`)).lineas.find((l) => l.materialId === e.mel)!;

test("dos proyectos que se disputan el mismo stock: el de delante lo reserva y solo el otro compra el faltante (no se compra el doble)", async () => {
  const e = await entorno();
  await e.nuevoItem(21, true); // 8.654 planchas
  const otro = await conSegundoProyecto(e);
  await post(e.app, `/api/materiales/${e.mel}/stock`, "almacen", { color: "panela", cantidad: 10 }, "PUT");
  const primero = await lineaMel(e, e.proyectoId); // el más antiguo va primero
  expect(primero.comprometidoOtros).toBe(0);
  expect(primero.faltante).toBe(0);
  const segundo = await lineaMel(e, otro);
  expect(segundo.comprometidoOtros).toBeCloseTo(8.654, 2);
  expect(segundo.disponible).toBeCloseTo(1.346, 2);
  expect(segundo.faltante).toBeCloseTo(7.308, 2);
  expect((primero.faltante ?? 0) + (segundo.faltante ?? 0)).toBeCloseTo(7.308, 2); // lo que de verdad falta: 17.308 − 10
});

test("la entrega más cercana va primero en la fila por el stock, aunque el proyecto sea más nuevo", async () => {
  const e = await entorno();
  await e.nuevoItem(21, true);
  const otro = await conSegundoProyecto(e);
  await post(e.app, `/api/materiales/${e.mel}/stock`, "almacen", { color: "panela", cantidad: 10 }, "PUT");
  await post(e.app, `/api/proyectos/${otro}`, "gerencia", { fechaDespacho: "2027-01-10" }, "PATCH");
  await post(e.app, `/api/proyectos/${e.proyectoId}`, "gerencia", { fechaDespacho: "2027-03-10" }, "PATCH");
  expect((await lineaMel(e, otro)).faltante).toBe(0);
  expect((await lineaMel(e, e.proyectoId)).faltante).toBeCloseTo(7.308, 2);
});

test("un proyecto archivado o sin ítems aprobados no compromete stock", async () => {
  const e = await entorno();
  await e.nuevoItem(21, true);
  const otro = await conSegundoProyecto(e);
  await post(e.app, `/api/materiales/${e.mel}/stock`, "almacen", { color: "panela", cantidad: 10 }, "PUT");
  await post(e.app, `/api/proyectos/${e.proyectoId}/archivar`, "gerencia"); // el de delante, archivado, ya no reserva
  expect((await lineaMel(e, otro)).comprometidoOtros).toBe(0);
  expect((await lineaMel(e, otro)).faltante).toBe(0);
  await post(e.app, `/api/proyectos/${e.proyectoId}/restaurar`, "gerencia");
  expect((await lineaMel(e, otro)).comprometidoOtros).toBeGreaterThan(0);

  const e2 = await entorno();
  await e2.nuevoItem(21, true);
  const otro2 = await conSegundoProyecto(e2, false); // por revisar: no cuenta
  await e2.deps.db.update(proyecto).set({ creadoEn: new Date(Date.now() - 120_000) }).where(eq(proyecto.id, otro2)); // y va por delante
  expect((await lineaMel(e2, e2.proyectoId)).comprometidoOtros).toBe(0);
});

test("el resumen y el avance también cuentan lo comprometido en otros proyectos", async () => {
  const e = await entorno();
  await e.nuevoItem(21, true);
  const otro = await conSegundoProyecto(e); // el segundo en la fila: el primero ya reservó el stock
  await post(e.app, `/api/materiales/${e.mel}/stock`, "almacen", { color: "panela", cantidad: 10 }, "PUT");
  const resumen = await leer<{ materialesConFaltante: number }>(e.app, `/api/proyectos/${otro}/resumen`);
  expect(resumen.materialesConFaltante).toBeGreaterThanOrEqual(1);
  const avance = await leer<{ items: { necesidades: { materialId: string; estado: string }[] }[] }>(e.app, `/api/proyectos/${otro}/avance`);
  expect(avance.items[0]!.necesidades.find((n) => n.materialId === e.mel)!.estado).toBe("falta");
});

test("la lista de compras separa lo que se compra (entero) de lo que hay que confirmar con Almacén", async () => {
  const e = await entorno();
  await e.nuevoItem(21, true); // melamina 8.654 planchas; 84 regatones; tubo sin consumo en optimizado
  await post(e.app, `/api/materiales/${e.mel}/stock`, "almacen", { color: "panela", cantidad: 3 }, "PUT");
  const r = await leer<{ comprar: { materialNombre: string; color: string | null; comprar: number; unidad: string }[]; confirmarStock: { materialNombre: string }[]; whatsapp: string }>(e.app, `/api/proyectos/${e.proyectoId}/compras`);
  expect(r.comprar).toMatchObject([{ materialNombre: "Melamina 18 mm", color: "panela", unidad: "plancha", comprar: 6 }]); // 8.654 − 3 = 5.654 → 6
  expect(r.confirmarStock.map((x) => x.materialNombre)).toContain("Regatón"); // sin stock cargado
  expect(r.whatsapp).toContain("https://wa.me/?text=");
  expect(decodeURIComponent(r.whatsapp)).toContain("Comprar:");
});

test("la lista de compras se descarga en CSV", async () => {
  const e = await entorno();
  await e.nuevoItem(21, true);
  await post(e.app, `/api/materiales/${e.mel}/stock`, "almacen", { color: "panela", cantidad: 3 }, "PUT");
  const res = await e.app.request(`/api/proyectos/${e.proyectoId}/compras?formato=csv`, { headers: { "x-rol": "almacen" } });
  expect(res.headers.get("content-type")).toContain("text/csv");
  expect(res.headers.get("content-disposition")).toContain("lista-de-compras");
  expect(await res.text()).toContain("Melamina 18 mm,panela,plancha,5.65,6");
});

type RespEtiquetas = { proyecto: { nombre: string; codigoOp: string | null }; items: { id: string; descripcion: string; etiquetas: number }[]; etiquetas: { itemId: string; itemDescripcion: string; descripcion: string; mueble: number; totalMuebles: number }[]; recortado: boolean };

test("las etiquetas: una por pieza física de cada ítem aprobado, con el ítem al que pertenecen", async () => {
  const e = await entorno();
  const aprobado = await e.nuevoItem(2, true); // 8 piezas distintas en 21 filas por unidad (ver PIEZAS_MEL)
  await e.nuevoItem(5, false); // por revisar: sin etiquetas
  const r = await leer<RespEtiquetas>(e.app, `/api/proyectos/${e.proyectoId}/etiquetas`);
  const porUnidad = PIEZAS_MEL.reduce((s, p) => s + p[3], 0); // 21
  expect(r.etiquetas.length).toBe(porUnidad * 2);
  expect(r.items).toEqual([{ id: aprobado, descripcion: "Cajonera", etiquetas: porUnidad * 2 }]);
  expect(r.etiquetas[0]).toMatchObject({ itemId: aprobado, itemDescripcion: "Cajonera", mueble: 1, totalMuebles: 2 });
  expect(r.proyecto.nombre).toBe("JRM Cajoneras");
});

test("las etiquetas se pueden pedir de un solo ítem", async () => {
  const e = await entorno();
  const a = await e.nuevoItem(1, true);
  await e.nuevoItem(3, true);
  const r = await leer<RespEtiquetas>(e.app, `/api/proyectos/${e.proyectoId}/etiquetas?itemId=${a}`);
  expect(new Set(r.etiquetas.map((x) => x.itemId))).toEqual(new Set([a]));
  expect(r.items.length).toBe(2); // la lista de ítems siempre trae todos para poder elegir
});

test("con demasiadas etiquetas se recorta y se avisa", async () => {
  const e = await entorno();
  await e.nuevoItem(200, true); // 21 × 200 = 4200
  const r = await leer<RespEtiquetas>(e.app, `/api/proyectos/${e.proyectoId}/etiquetas`);
  expect(r.etiquetas.length).toBe(2000);
  expect(r.recortado).toBe(true);
});

type Opt = { lineas: { materialId: string; materialNombre: string; unidadCompra: string; color: string | null; estimado: number; optimizado: number | null; registradoPor: string | null; registradoEn: string | null; desactualizado: boolean; archivo: { tipo: string; nombre: string } | null; detalle: { areaPiezasM2: number; areaPlanchaM2: number; minimoTeorico: number; utilizacion: number; aviso: string } | null }[] };

test("la optimización detalla cada material: estimado, optimizado, quién y cuándo, el archivo del resultado y el chequeo contra el área de piezas", async () => {
  const { deps, app, proyectoId, mel, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  const [a] = await deps.db.insert(archivo).values({ tipo: "application/pdf", clave: "x.pdf", nombreOriginal: "sketchcut.pdf", tamanoBytes: 10 }).returning();
  await post(app, `/api/proyectos/${proyectoId}/optimizado`, "planta", { materialId: mel, color: "panela", cantidad: 10, archivoId: a!.id }, "PUT");
  const o = await leer<Opt>(app, `/api/proyectos/${proyectoId}/optimizacion`);
  const l = o.lineas.find((x) => x.materialId === mel)!;
  expect(l).toMatchObject({ materialNombre: "Melamina 18 mm", unidadCompra: "plancha", color: "panela", optimizado: 10, desactualizado: false, archivo: { tipo: "application/pdf", nombre: "sketchcut.pdf" } });
  expect(l.estimado).toBeCloseTo(8.654, 2);
  expect(l.registradoPor).toEqual(expect.any(String));
  expect(Date.now() - new Date(l.registradoEn!).getTime()).toBeLessThan(10_000);
  expect(l.detalle).toMatchObject({ minimoTeorico: 9, aviso: "ninguno" });
  expect(l.detalle!.areaPiezasM2).toBeCloseTo(45.4, 1);
  expect(l.detalle!.utilizacion).toBeCloseTo(0.865, 2);
});

test("la optimización muestra también lo que aún no se optimizó, sin inventar datos del registro", async () => {
  const { app, proyectoId, mel, nuevoItem } = await entorno();
  await nuevoItem(21, true);
  const l = (await leer<Opt>(app, `/api/proyectos/${proyectoId}/optimizacion`)).lineas.find((x) => x.materialId === mel)!;
  expect(l).toMatchObject({ optimizado: null, registradoPor: null, registradoEn: null, archivo: null, detalle: null });
});

test("un ítem aprobado con el modelo de otro tipo de mueble no cuenta como trabajo ni como material, y se avisa", async () => {
  const { proyectoConItems } = await import("../../web/fixturas");
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30 } });
  const app = crearApp(deps);
  const f = await proyectoConItems(deps);
  // Un anaquel metálico enlazado, por error, al modelo de la Mesa CPU y aprobado.
  const [mal] = await deps.db.insert(itemProyecto).values({
    proyectoId: f.proyectoId, descripcion: "ANAQUEL METALICO CON BANDEJAS 80X50X1.80", cantidad: 6, versionModeloId: f.versionId, versionCongeladaId: f.versionId,
    estado: "aprobado_tecnico", colores: { melamina: "Haya", metal: "Negro" },
  }).returning();

  const trabajo = await leer<{ itemId: string }[]>(app, `/api/proyectos/${f.proyectoId}/trabajo?area=melamina`);
  expect(trabajo.some((l) => l.itemId === mal!.id)).toBe(false);
  expect(trabajo.some((l) => l.itemId === f.aprobado)).toBe(true);
  const etiquetas = await leer<{ items: { id: string }[] }>(app, `/api/proyectos/${f.proyectoId}/etiquetas`);
  expect(etiquetas.items.some((i) => i.id === mal!.id)).toBe(false);
  const avance = await leer<{ items: { itemId: string; areas: unknown[]; modeloEquivocado: boolean; aviso: string | null }[] }>(app, `/api/proyectos/${f.proyectoId}/avance`);
  const fila = avance.items.find((i) => i.itemId === mal!.id)!;
  expect(fila.areas).toEqual([]);
  expect(fila.modeloEquivocado).toBe(true);
  expect(fila.aviso).toMatch(/anaquel/i);
  expect(avance.items.find((i) => i.itemId === f.aprobado)!.modeloEquivocado).toBe(false);
});
