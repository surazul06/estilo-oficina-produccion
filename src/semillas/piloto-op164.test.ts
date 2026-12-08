import { test, expect } from "bun:test";
import { crearApp } from "../api/app";
import { depsDePrueba } from "../api/prueba";
import { emparejarModelo } from "../domain/emparejar-modelo";
import { tiposCompatibles } from "../domain/tipo-mueble";
import { cargarBibliotecaPiloto, cargarModelosDeFamilias, cargarPilotoOp164, MODELOS, MODELOS_FAMILIAS } from "./piloto-op164";

async function cargado() {
  const app = crearApp(await depsDePrueba());
  const r = await cargarPilotoOp164(app);
  return { app, ...r };
}
const get = async <T>(app: ReturnType<typeof crearApp>, ruta: string) => (await app.request(ruta, { headers: { "x-rol": "diseno" } })).json() as Promise<T>;

test("carga los 6 modelos como borrador de fuente propuesta_ia, con sus pendientes anotados", async () => {
  const { app } = await cargado();
  const modelos = await get<{ id: string; codigo: string; versiones: { id: string; estado: string }[] }[]>(app, "/api/modelos");
  expect(modelos.map((m) => m.codigo).sort()).toEqual(MODELOS.map((m) => m.codigo).sort());
  for (const m of modelos) {
    expect(m.versiones).toMatchObject([{ estado: "borrador" }]);
    const v = await get<{ notas: string; fuente: string }>(app, `/api/versiones/${m.versiones[0]!.id}`);
    expect(v.fuente).toBe("propuesta_ia");
    expect(v.notas).toContain("Pendiente de completar");
  }
});

test("la mesa de 65×65 lleva su tablero y la base del porta CPU con las medidas del plano", async () => {
  const { app, modelos } = await cargado();
  const v = await get<{ piezas: { nombre: string; largoMm: number; anchoMm: number; consumoPorUnidad: number }[] }>(app, `/api/versiones/${modelos["MES-CPU-650"]}`);
  expect(v.piezas.map((p) => [p.nombre, p.largoMm, p.anchoMm])).toEqual([["Tablero superior", 650, 650], ["Base porta CPU", 400, 275]]);
  expect(v.piezas[0]!.consumoPorUnidad).toBeCloseTo(0.4225);
});

test("las sillas tienen asiento y respaldar como piezas de terceros", async () => {
  const { app, modelos } = await cargado();
  const v = await get<{ piezas: { area: string }[] }>(app, `/api/versiones/${modelos["SIL-DOC-PRISMA"]}`);
  expect(v.piezas.map((p) => p.area)).toEqual(["tercero", "tercero"]);
});

test("el proyecto trae los 6 ítems de la OP con sus cantidades y la norma MINEDU", async () => {
  const { app, proyectoId } = await cargado();
  const p = await get<{ normaAplicable: string; codigoOp: string; items: { cantidad: number; estado: string; colores: Record<string, string> }[] }>(app, `/api/proyectos/${proyectoId}`);
  expect(p).toMatchObject({ normaAplicable: "minedu_ebr", codigoOp: "Z0100-164" });
  expect(p.items.map((i) => i.cantidad).sort((a, b) => a - b)).toEqual([1, 10, 11, 20, 20, 62]);
  expect(p.items.every((i) => i.estado === "por_revisar")).toBe(true);
  expect(p.items.find((i) => i.cantidad === 11)!.colores).toMatchObject({ melamina: "Haya", canto: "Negro" });
});

test("el candado: ningún ítem se puede aprobar mientras las versiones sigan en borrador", async () => {
  const { app, proyectoId } = await cargado();
  const { items } = await get<{ items: { id: string }[] }>(app, `/api/proyectos/${proyectoId}`);
  for (const i of items) {
    const res = await app.request(`/api/items/${i.id}/transicion`, { method: "POST", headers: { "content-type": "application/json", "x-rol": "diseno" }, body: JSON.stringify({ hacia: "aprobado_tecnico" }) });
    expect(res.status).toBe(409);
  }
  expect((await get<{ lineas: unknown[] }>(app, `/api/proyectos/${proyectoId}/requerimiento`)).lineas).toEqual([]);
});

test("cargar dos veces falla con un mensaje claro y no duplica", async () => {
  const { app } = await cargado();
  await expect(cargarPilotoOp164(app)).rejects.toThrow("ya están cargados");
  expect((await get<unknown[]>(app, "/api/modelos")).length).toBe(6);
});

test("con sinProyecto carga solo la biblioteca (materiales y modelos) y la OP se puede importar después", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const r = await cargarPilotoOp164(app, { sinProyecto: true });
  expect(r.proyectoId).toBe("");
  expect(Object.keys(r.modelos).length).toBe(6);
  const proyectos = (await (await app.request("/api/proyectos", { headers: { "x-rol": "ventas" } })).json()) as unknown[];
  expect(proyectos.length).toBe(0);
});

// ---- Ítems 7 a 13 de la OP: modelos que no existían (anaqueles, libreros, mesas con base tubular, banca) ----

test("las familias cargan 7 modelos nuevos en borrador de fuente propuesta_ia, uno por ítem 7 a 13", async () => {
  const app = crearApp(await depsDePrueba());
  const r = await cargarModelosDeFamilias(app);
  expect(Object.keys(r).sort()).toEqual(MODELOS_FAMILIAS.map((m) => m.codigo).sort());
  expect(MODELOS_FAMILIAS.length).toBe(7);
  for (const id of Object.values(r)) {
    const v = await get<{ estado: string; fuente: string; notas: string }>(app, `/api/versiones/${id}`);
    expect(v).toMatchObject({ estado: "borrador", fuente: "propuesta_ia" });
    expect(v.notas).toContain("Pendiente de completar");
  }
});

test("solo se carga lo que la ficha dice: las mesas traen su tablero con cantos gruesos y los anaqueles sus accesorios", async () => {
  const app = crearApp(await depsDePrueba());
  const r = await cargarModelosDeFamilias(app);
  type V = { piezas: { nombre: string; largoMm: number; anchoMm: number; cantoL1: string }[]; accesorios: { materialId: string; cantidadPorUnidad: number }[] };
  const mesaPersonal = await get<V>(app, `/api/versiones/${r["M-A2"]}`);
  expect(mesaPersonal.piezas.map((p) => [p.nombre, p.largoMm, p.anchoMm, p.cantoL1])).toEqual([["Tablero superior", 800, 600, "grueso"]]);
  const mesa2m = await get<V>(app, `/api/versiones/${r["M-A1"]}`);
  expect(mesa2m.piezas.map((p) => [p.largoMm, p.anchoMm])).toEqual([[2000, 1000]]);
  // Anaquel: 4 regatones, 8 esquineros y 56 pernos con tuerca (tal cual la ficha); estantería: 6, 8 y 56.
  const anaquel = await get<V>(app, `/api/versiones/${r["ANAQ-MET-800"]}`);
  expect(anaquel.accesorios.map((a) => a.cantidadPorUnidad).sort((a, b) => a - b)).toEqual([4, 8, 56]);
  const estanteria = await get<V>(app, `/api/versiones/${r["ESTANT-MET-1500"]}`);
  expect(estanteria.accesorios.map((a) => a.cantidadPorUnidad).sort((a, b) => a - b)).toEqual([6, 8, 56]);
  // Libreros, estante y banca: la ficha no lista piezas, así que no se inventa ninguna.
  for (const codigo of ["LIBR-1", "EST", "BANCA-RED-300"]) {
    expect((await get<V>(app, `/api/versiones/${r[codigo]}`)).piezas).toEqual([]);
  }
});

test("cada modelo nuevo es del mismo tipo de mueble que su ítem de la OP (para que no se enlace uno equivocado)", () => {
  const descripcionesOp: Record<string, string> = {
    "ANAQ-MET-800": "ANAQUEL METALICO CON DIVISIONES HORIZONTALES CADA 0.50 CM (4 niveles) (B) METALICO CON BANDEJAS DE METALICA 80X50X1.80",
    "LIBR-1": "LIBRERO DE MELAMINE CON 05 DIVISIONES HORIZONTALES CADA 1.60x40x2.10",
    "M-A2": "MESA DE MELAMINE PARA EL PERSONAL DE 60x80x80",
    "BANCA-RED-300": "BANCA REDONDA METÁLICA CON ASIENTO DE MADERA D=0.30 H=0.80 (REGULABLE)",
    "M-A1": "MESA DE MELAMINE DE 18mm 100x200x75 CON BASE Y PARANTES METÁLICOS",
    "ESTANT-MET-1500": "ESTANTERIA METALICA DE 1.50x40x2.10 con 05 bandejas",
    "EST": "ESTANTE DE MELAMINA 1.20x60x2.10",
  };
  for (const m of MODELOS_FAMILIAS) expect(tiposCompatibles(descripcionesOp[m.codigo]!, m)).toBe(true);
  // y un anaquel no se acepta para una mesa
  expect(tiposCompatibles(descripcionesOp["M-A1"]!, MODELOS_FAMILIAS.find((m) => m.codigo === "ANAQ-MET-800")!)).toBe(false);
});

test("se puede repetir y no duplica ni falla; tampoco toca los 6 modelos que ya estaban", async () => {
  const app = crearApp(await depsDePrueba());
  await cargarPilotoOp164(app, { sinProyecto: true });
  const materialesAntes = (await get<unknown[]>(app, "/api/materiales")).length;
  await cargarModelosDeFamilias(app);
  const segunda = await cargarModelosDeFamilias(app);
  expect(Object.keys(segunda)).toEqual([]); // nada nuevo que cargar
  expect((await get<unknown[]>(app, "/api/modelos")).length).toBe(13);
  const materiales = await get<{ nombre: string }[]>(app, "/api/materiales");
  expect(materiales.length).toBe(materialesAntes + 2); // solo esquinero y perno: el regatón de PVC y la melamina se reutilizan
  expect(new Set(materiales.map((m) => m.nombre)).size).toBe(materiales.length);
});

test("funciona también en una base vacía: crea los materiales que necesita", async () => {
  const app = crearApp(await depsDePrueba());
  const r = await cargarModelosDeFamilias(app);
  expect(Object.keys(r).length).toBe(7);
  const nombres = (await get<{ nombre: string }[]>(app, "/api/materiales")).map((m) => m.nombre);
  expect(nombres).toContain("Melamina 18 mm");
  expect(nombres).toContain("Regatón de PVC");
});

test("cargarBibliotecaPiloto: en una base vacía carga los 6 + 7; si los 6 ya estaban (producción), solo agrega los 7; y repetir no hace nada", async () => {
  const vacia = crearApp(await depsDePrueba());
  expect(await cargarBibliotecaPiloto(vacia)).toEqual({ base: 6, familias: 7 });
  expect((await get<unknown[]>(vacia, "/api/modelos")).length).toBe(13);

  const conSeis = crearApp(await depsDePrueba());
  await cargarPilotoOp164(conSeis, { sinProyecto: true });
  expect(await cargarBibliotecaPiloto(conSeis)).toEqual({ base: 0, familias: 7 });
  expect(await cargarBibliotecaPiloto(conSeis)).toEqual({ base: 0, familias: 0 });
  expect((await get<unknown[]>(conSeis, "/api/modelos")).length).toBe(13);
});

test("cargarBibliotecaPiloto recupera una carga base incompleta: crea los modelos que faltan y completa los que quedaron sin despiece, sin tocar lo que Diseño ya editó", async () => {
  const app = crearApp(await depsDePrueba());
  const D = { "x-rol": "diseno", "content-type": "application/json" };
  const base = MODELOS.find((m) => m.codigo === "ESC-DOC")!, editado = MODELOS.find((m) => m.codigo === "TAB-RESP")!;
  // Carga interrumpida: ESC-DOC quedó solo con su modelo (sin versión) y TAB-RESP con versión vacía, que Diseño ya tocó (despiece propio).
  await app.request("/api/modelos", { method: "POST", headers: D, body: JSON.stringify({ codigo: base.codigo, nombre: base.nombre, categoria: base.categoria }) });
  const tab = (await (await app.request("/api/modelos", { method: "POST", headers: D, body: JSON.stringify({ codigo: editado.codigo, nombre: editado.nombre, categoria: editado.categoria }) })).json()) as { id: string };
  const v = (await (await app.request(`/api/modelos/${tab.id}/versiones`, { method: "POST", headers: D, body: JSON.stringify({ fuente: "manual" }) })).json()) as { id: string };
  await app.request(`/api/versiones/${v.id}/despiece`, { method: "PUT", headers: D, body: JSON.stringify({ piezas: [{ nombre: "Pieza de Diseño", area: "tercero", cantidadPorUnidad: 1 }], accesorios: [] }) });

  const r = await cargarBibliotecaPiloto(app);
  expect(r).toEqual({ base: 5, familias: 7 }); // 4 que faltaban + ESC-DOC completado; TAB-RESP no se toca
  const modelos = await get<{ id: string; codigo: string; versiones: { id: string }[] }[]>(app, "/api/modelos");
  expect(modelos.length).toBe(13);
  const esc = modelos.find((m) => m.codigo === "ESC-DOC")!;
  expect(esc.versiones.length).toBe(1);
  expect((await get<{ piezas: unknown[] }>(app, `/api/versiones/${esc.versiones[0]!.id}`)).piezas.length).toBeGreaterThan(0);
  expect((await get<{ piezas: { nombre: string }[] }>(app, `/api/versiones/${v.id}`)).piezas.map((p) => p.nombre)).toEqual(["Pieza de Diseño"]);
  expect(await cargarBibliotecaPiloto(app)).toEqual({ base: 0, familias: 0 });
  const materiales = await get<{ nombre: string }[]>(app, "/api/materiales");
  expect(new Set(materiales.map((m) => m.nombre)).size).toBe(materiales.length);
});

test("al importar la OP, cada uno de sus 13 ítems se enlaza con su modelo (y ninguno con otro)", () => {
  const biblioteca = [...MODELOS, ...MODELOS_FAMILIAS].map((m) => ({ modeloId: m.codigo, versionId: `v-${m.codigo}`, codigo: m.codigo, nombre: m.nombre, categoria: m.categoria }));
  const op: [string, string][] = [
    ["MESAS DE MELAMINE DE 18mm 65x65x80 CON PARANTES METALICOS (A) METAL MELAMINA 18MM CON PORTA CPU Y PORTA TECLADO", "MES-CPU-650"],
    ["ESCRITORIO PARA DOCENTES DE MELAMINA DE 18mm 120X60x80 CON 02 CAJONES", "ESC-DOC"],
    ["SILLA PARA DOCENTES (MODELO PRISMA)", "SIL-DOC-PRISMA"],
    ["SILLA DE POLIPROPILENO PARA ALUMNOS (MODELO PRISMA)", "SIL-EST-PRISMA"],
    ["TABURETE CON RESPALDAR MOVIBLE Y NIVELABLE D=0.40, H=0.50; 0.75", "TAB-RESP"],
    ["MESAS DE MELAMINA DE 18mm 100x50x80 CON DIVISIONES PARA CPU Y TECLADO", "MES-CPU-1000"],
    ["ANAQUEL METALICO CON DIVISIONES HORIZONTALES CADA 0.50 CM (4 niveles) (B) METALICO CON BANDEJAS DE METALICA 80X50X1.80", "ANAQ-MET-800"],
    ["LIBRERO DE MELAMINE CON 05 DIVISIONES HORIZONTALES CADA 1.60x40x2.10", "LIBR-1"],
    ["MESA DE MELAMINE PARA EL PERSONAL DE 60x80x80", "M-A2"],
    ["BANCA REDONDA METÁLICA CON ASIENTO DE MADERA D=0.30 H=0.80 (REGULABLE)", "BANCA-RED-300"],
    ["MESA DE MELAMINE DE 18mm 100x200x75 CON BASE Y PARANTES METÁLICOS", "M-A1"],
    ["ESTANTERIA METALICA DE 1.50x40x2.10 (De acuerdo a la medida tendra dos uniones por el formato de la plancha 1.20) con 05 bandejas", "ESTANT-MET-1500"],
    ["ESTANTE DE MELAMINA 1.20x60x2.10", "EST"],
  ];
  for (const [descripcion, esperado] of op) expect([descripcion.slice(0, 30), emparejarModelo(descripcion, biblioteca)?.modeloId]).toEqual([descripcion.slice(0, 30), esperado]);
});
