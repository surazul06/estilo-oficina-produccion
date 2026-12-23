import { test, expect } from "bun:test";
import { eq } from "drizzle-orm";
import { crearApp } from "../app";
import { depsDePrueba, json } from "../prueba";
import { movimientoStock, recepcion, stock } from "../../db/schema";
import { proyectoConItems } from "../../web/fixturas";

type App = ReturnType<typeof crearApp>;
type Deps = Awaited<ReturnType<typeof depsDePrueba>>;
const llamar = (app: App, ruta: string, rol: string | null, cuerpo?: unknown, metodo = "POST") => app.request(ruta, json(rol, cuerpo, metodo));
const leer = async <T>(app: App, ruta: string, rol = "almacen") => (await app.request(ruta, { headers: { "x-rol": rol } })).json() as Promise<T>;

async function entorno() {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const f = await proyectoConItems(deps);
  return { deps, app, f };
}
/** Un pedido de 10 unidades de un material, ya comprado por Compras. */
async function compraDe(app: App, materialId: string, cantidad = 10) {
  const pedidoId = ((await (await llamar(app, "/api/pedidos", "almacen", { lineas: [{ materialId, cantidad }] })).json()) as { id: string }).id;
  const lineaId = (await leer<{ lineas: { id: string }[] }>(app, `/api/pedidos/${pedidoId}`)).lineas[0]!.id;
  const k = await llamar(app, `/api/pedidos/lineas/${lineaId}/compras`, "compras", { proveedor: { nombre: "Maderera Sur" }, cantidad, precioUnitario: 10, incluyeIgv: true });
  return { pedidoId, compraId: ((await k.json()) as { id: string }).id };
}
const saldo = async (deps: Deps, materialId: string) => (await deps.db.select().from(stock).where(eq(stock.materialId, materialId)))[0]?.cantidad;
type Mov = { tipo: string; saldoAntes: number | null; saldoDespues: number; diferencia: number | null; usuario: string; pedidoId: string | null; recepcionId: string | null };
const movimientos = (app: App, materialId: string, rol = "almacen") => leer<Mov[]>(app, `/api/materiales/${materialId}/movimientos`, rol);

test("pedido de 10, saldo inicial 5, recibir 4 deja 9 y 6 pendientes, y el historial lo explica", async () => {
  const { deps, app, f } = await entorno();
  expect((await llamar(app, `/api/materiales/${f.reg}/stock`, "almacen", { color: null, cantidad: 5 }, "PUT")).status).toBe(200);
  const { pedidoId, compraId } = await compraDe(app, f.reg);
  const res = await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "intento-0001" });
  expect(res.status).toBe(201);
  const { id: recepcionId } = (await res.json()) as { id: string };

  expect(await saldo(deps, f.reg)).toBe(9);
  const det = await leer<{ lineas: { comprado: number; recibido: number; estado: string }[] }>(app, `/api/pedidos/${pedidoId}`);
  expect(det.lineas[0]).toMatchObject({ comprado: 10, recibido: 4, estado: "recibida_parcial" });
  expect(10 - det.lineas[0]!.recibido).toBe(6);

  // Compras y Almacén ven el mismo historial, con la misma explicación del 9.
  for (const rol of ["almacen", "compras", "planta"]) {
    expect(await movimientos(app, f.reg, rol)).toMatchObject([
      { tipo: "recepcion", saldoAntes: 5, saldoDespues: 9, diferencia: 4, usuario: "almacen", pedidoId, recepcionId },
      { tipo: "ajuste_manual", saldoAntes: null, saldoDespues: 5, diferencia: null, usuario: "almacen", pedidoId: null },
    ]);
  }
  expect((await app.request(`/api/materiales/${f.reg}/movimientos`)).status).toBe(401);
});

test("repetir el mismo envío con la misma clave no suma otra vez; otra clave es otra recepción", async () => {
  const { deps, app, f } = await entorno();
  const { compraId } = await compraDe(app, f.reg);
  const uno = await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "intento-0001" });
  const { id } = (await uno.json()) as { id: string };
  const otra = await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "intento-0001" });
  expect(otra.status).toBe(200);
  expect(await otra.json()).toEqual({ id, repetida: true });
  expect(await saldo(deps, f.reg)).toBe(4);
  expect(await deps.db.select().from(recepcion)).toHaveLength(1);
  expect(await deps.db.select().from(movimientoStock)).toHaveLength(1);

  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "intento-0002" })).status).toBe(201);
  expect(await saldo(deps, f.reg)).toBe(8);
  // completar la compra y reintentar el primer envío después: sigue respondiendo lo ya registrado, no un rechazo
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 2, clave: "intento-0003" })).status).toBe(201);
  const tarde = await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "intento-0001" });
  expect(tarde.status).toBe(200);
  expect(await saldo(deps, f.reg)).toBe(10);
});

test("dos envíos a la vez con la misma clave dejan una sola recepción", async () => {
  const { deps, app, f } = await entorno();
  const { compraId } = await compraDe(app, f.reg);
  const respuestas = await Promise.all([1, 2, 3].map(() => llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "mismo-envio-1" })));
  expect(respuestas.every((r) => r.status === 200 || r.status === 201)).toBe(true);
  expect(new Set(await Promise.all(respuestas.map(async (r) => ((await r.json()) as { id: string }).id))).size).toBe(1);
  expect(await saldo(deps, f.reg)).toBe(4);
  expect(await deps.db.select().from(recepcion)).toHaveLength(1);
  expect(await deps.db.select().from(movimientoStock)).toHaveLength(1);
});

test("sin clave la recepción funciona como antes; una clave demasiado corta se rechaza", async () => {
  const { deps, app, f } = await entorno();
  const { compraId } = await compraDe(app, f.reg);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 3, clave: "corta" })).status).toBe(400);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 3 })).status).toBe(201);
  expect(await saldo(deps, f.reg)).toBe(3);
  expect(await movimientos(app, f.reg)).toMatchObject([{ tipo: "recepcion", saldoAntes: null, saldoDespues: 3 }]);
});

test("recibir de más o sin permiso se rechaza sin tocar saldo, recepciones ni historial", async () => {
  const { deps, app, f } = await entorno();
  const { compraId } = await compraDe(app, f.reg);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 11, clave: "demasiado-1" })).status).toBe(409);
  expect((await llamar(app, `/api/compras/${compraId}/recepciones`, "compras", { cantidad: 1, clave: "sin-permiso-1" })).status).toBe(403);
  expect(await saldo(deps, f.reg)).toBeUndefined();
  expect(await deps.db.select().from(recepcion)).toHaveLength(0);
  expect(await deps.db.select().from(movimientoStock)).toHaveLength(0);
});

test("anular una recepción devuelve el saldo y lo deja en el historial", async () => {
  const { deps, app, f } = await entorno();
  await llamar(app, `/api/materiales/${f.reg}/stock`, "almacen", { color: null, cantidad: 5 }, "PUT");
  const { compraId } = await compraDe(app, f.reg);
  const { id } = (await (await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "intento-0001" })).json()) as { id: string };
  expect((await llamar(app, `/api/recepciones/${id}`, "almacen", undefined, "DELETE")).status).toBe(200);
  expect(await saldo(deps, f.reg)).toBe(5);
  expect((await movimientos(app, f.reg))[0]).toMatchObject({ tipo: "anulacion_recepcion", saldoAntes: 9, saldoDespues: 5, usuario: "almacen", recepcionId: id });
  // la recepción anulada ya no se puede anular otra vez ni deja un movimiento más
  expect((await llamar(app, `/api/recepciones/${id}`, "almacen", undefined, "DELETE")).status).toBe(409);
  expect(await deps.db.select().from(movimientoStock)).toHaveLength(3);
});

test("editar un saldo con una revisión vieja se rechaza y no cambia nada; recibir también cuenta como cambio", async () => {
  const { deps, app, f } = await entorno();
  await llamar(app, `/api/materiales/${f.reg}/stock`, "almacen", { color: null, cantidad: 5 }, "PUT");
  const visto = (await deps.db.select().from(stock))[0]!.revision; // lo que vio Almacén al abrir
  const { compraId } = await compraDe(app, f.reg);
  await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "intento-0001" }); // otra persona recibe mientras tanto
  const res = await llamar(app, `/api/materiales/${f.reg}/stock`, "almacen", { color: null, cantidad: 7, revision: visto }, "PUT");
  expect(res.status).toBe(409);
  expect(((await res.json()) as { error: string }).error).toContain("ahora es 9");
  expect(await saldo(deps, f.reg)).toBe(9);
  expect(await deps.db.select().from(movimientoStock)).toHaveLength(2);

  // con la versión vigente sí guarda y queda anotado
  const vigente = (await deps.db.select().from(stock))[0]!.revision;
  expect((await llamar(app, `/api/materiales/${f.reg}/stock`, "compras", { color: null, cantidad: 7, revision: vigente }, "PUT")).status).toBe(200);
  expect((await movimientos(app, f.reg))[0]).toMatchObject({ tipo: "ajuste_manual", saldoAntes: 9, saldoDespues: 7, usuario: "compras" });
  // guardar el mismo valor no inventa un movimiento
  await llamar(app, `/api/materiales/${f.reg}/stock`, "compras", { color: null, cantidad: 7 }, "PUT");
  expect(await deps.db.select().from(movimientoStock)).toHaveLength(3);
});

test("las cargas CSV anotan un movimiento por fila cambiada, con saldo antes y después", async () => {
  const { deps, app, f } = await entorno();
  await llamar(app, `/api/materiales/${f.reg}/stock`, "almacen", { color: null, cantidad: 5 }, "PUT");
  const mat = (await leer<{ id: string; nombre: string }[]>(app, "/api/materiales")).find((m) => m.id === f.reg)!;
  const res = await app.request("/api/stock/carga?aplicar=1", { method: "POST", headers: { "x-rol": "compras", "content-type": "text/plain" }, body: `material,color,cantidad\n${mat.nombre},,12\n` });
  const cuerpo = (await res.json()) as { aplicado: boolean; omitidas: number };
  expect(res.status).toBe(200);
  expect(cuerpo).toMatchObject({ aplicado: true, omitidas: 0 });
  expect(await saldo(deps, f.reg)).toBe(12);
  expect((await movimientos(app, f.reg))[0]).toMatchObject({ tipo: "carga_csv", saldoAntes: 5, saldoDespues: 12, usuario: "compras" });
});

test("el historial no lleva precios ni proveedores", async () => {
  const { app, f } = await entorno();
  const { compraId } = await compraDe(app, f.reg);
  await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "intento-0001" });
  const texto = JSON.stringify(await movimientos(app, f.reg, "planta"));
  for (const prohibido of ["precio", "Maderera", "proveedor", "monto"]) expect(texto).not.toContain(prohibido);
});

test("tras reiniciar la aplicación sobre la misma base, el saldo y el historial son los mismos", async () => {
  const { deps, app, f } = await entorno();
  const { compraId } = await compraDe(app, f.reg);
  await llamar(app, `/api/compras/${compraId}/recepciones`, "almacen", { cantidad: 4, clave: "intento-0001" });
  const antes = await movimientos(app, f.reg);
  const reiniciada = crearApp(deps);
  expect(await movimientos(reiniciada, f.reg, "compras")).toEqual(antes);
  expect(await saldo(deps, f.reg)).toBe(4);
});
