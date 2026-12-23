import { test, expect } from "bun:test";
import { cleanup, fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { compra, comprobante, cotizacion, movimientoStock, pago, lineaPedido, material, pedido, proveedor, recepcion, stock } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conPedido(rol: Parameters<typeof entornoWeb>[0], conCompra = false) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps);
  const [p] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen", proyectoId: f.proyectoId, nota: "Para el aula 1" }).returning();
  const [l] = await deps.db.insert(lineaPedido).values({ pedidoId: p!.id, materialId: f.reg, color: "Negro", cantidad: 20 }).returning();
  let compraId: string | null = null;
  if (conCompra) {
    const [prov] = await deps.db.insert(proveedor).values({ nombre: "Maderera Sur", nombreNormalizado: "maderera sur" }).returning();
    const [k] = await deps.db.insert(compra).values({ lineaId: l!.id, proveedorId: prov!.id, cantidad: 20, precioUnitario: 3.5, incluyeIgv: true, registradoPor: "usuario-compras" }).returning();
    compraId = k!.id;
  }
  return { deps, f, pedidoId: p!.id, lineaId: l!.id, compraId };
}

test("ventas ve el pedido y su estado, pero ninguna palabra de precio ni de proveedor", async () => {
  const { pedidoId } = await conPedido("ventas", true);
  montar(`/pedidos/${pedidoId}`);
  await screen.findByRole("heading", { name: "Pedido" });
  expect(screen.getByText("Regatón de PVC")).toBeTruthy();
  expect(screen.getByText("Comprada")).toBeTruthy();
  const texto = document.body.textContent ?? "";
  for (const palabra of [/precio/i, /proveedor/i, /IGV/i, /Maderera/i, /S\//, /Registrar compra/i]) expect(texto).not.toMatch(palabra);
});

test("compras ve el formulario «Registrar compra» y registra una compra con proveedor nuevo", async () => {
  const { deps, pedidoId, lineaId } = await conPedido("compras");
  montar(`/pedidos/${pedidoId}`);
  await screen.findByRole("heading", { name: "Pedido" });
  fireEvent.click(screen.getByRole("button", { name: "Registrar compra" }));
  fireEvent.input(screen.getByLabelText("Proveedor"), { target: { value: "Ferretería Lima" } });
  fireEvent.input(screen.getByLabelText("Cantidad comprada"), { target: { value: "12" } });
  fireEvent.input(screen.getByLabelText("Precio por unidad (S/)"), { target: { value: "3.5" } });
  fireEvent.click(screen.getByLabelText("El precio incluye IGV"));
  fireEvent.click(screen.getByRole("button", { name: "Guardar compra" }));
  await waitFor(async () => expect(await deps.db.select().from(compra)).toHaveLength(1));
  const [k] = await deps.db.select().from(compra);
  expect(k).toMatchObject({ lineaId, cantidad: 12, precioUnitario: 3.5, incluyeIgv: true });
  expect((await deps.db.select().from(proveedor))[0]!.nombre).toBe("Ferretería Lima");
  await screen.findByText("Comprada parcial");
});

test("compras elige un proveedor que ya existe de la lista", async () => {
  const { deps, pedidoId } = await conPedido("compras", true);
  await deps.db.delete(compra);
  montar(`/pedidos/${pedidoId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Registrar compra" }));
  fireEvent.input(screen.getByLabelText("Proveedor"), { target: { value: "Maderera Sur" } });
  fireEvent.input(screen.getByLabelText("Cantidad comprada"), { target: { value: "20" } });
  fireEvent.input(screen.getByLabelText("Precio por unidad (S/)"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar compra" }));
  await waitFor(async () => expect(await deps.db.select().from(compra)).toHaveLength(1));
  expect(await deps.db.select().from(proveedor)).toHaveLength(1);
});

test("un error de la API (comprar de más) se muestra y no deja nada guardado", async () => {
  const { deps, pedidoId } = await conPedido("compras");
  montar(`/pedidos/${pedidoId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Registrar compra" }));
  fireEvent.input(screen.getByLabelText("Proveedor"), { target: { value: "Ferretería Lima" } });
  fireEvent.input(screen.getByLabelText("Cantidad comprada"), { target: { value: "99" } });
  fireEvent.input(screen.getByLabelText("Precio por unidad (S/)"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar compra" }));
  await screen.findByRole("alert");
  expect(await deps.db.select().from(compra)).toHaveLength(0);
});

test("almacén confirma una recepción y el stock sube; ve precios y proveedor pero no el formulario de compra", async () => {
  const { deps, pedidoId, compraId, f } = await conPedido("almacen", true);
  montar(`/pedidos/${pedidoId}`);
  await screen.findByText(/Maderera Sur/);
  expect(screen.queryByRole("button", { name: "Registrar compra" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Confirmar recepción/ }));
  fireEvent.input(screen.getByLabelText("Cantidad recibida"), { target: { value: "8" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar recepción" }));
  await waitFor(async () => expect(await deps.db.select().from(recepcion)).toHaveLength(1));
  expect((await deps.db.select().from(recepcion))[0]).toMatchObject({ compraId, cantidad: 8 });
  const [s] = await deps.db.select().from(stock).where(eq(stock.materialId, f.reg));
  expect(s!.cantidad).toBe(8);
  await screen.findByText("Recibida parcial");
});

test("planta ve precios pero no puede registrar compras ni recepciones", async () => {
  const { pedidoId } = await conPedido("planta", true);
  montar(`/pedidos/${pedidoId}`);
  await screen.findByText(/Maderera Sur/);
  expect(screen.queryByRole("button", { name: "Registrar compra" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^Confirmar recepción/ })).toBeNull();
});

test("almacén anula una recepción equivocada: el stock baja y queda marcada «Anulada»; planta no ve «Anular»", async () => {
  const { deps, pedidoId, compraId, f } = await conPedido("almacen", true);
  await deps.db.insert(stock).values({ materialId: f.reg, color: "Negro", cantidad: 8 });
  const [viva] = await deps.db.insert(recepcion).values({ compraId: compraId!, cantidad: 8, registradoPor: "usuario-almacen" }).returning();
  await deps.db.insert(recepcion).values({ compraId: compraId!, cantidad: 1, registradoPor: "usuario-almacen", anuladaEn: new Date(), anuladaPor: "usuario-almacen" });
  window.confirm = () => true;
  montar(`/pedidos/${pedidoId}`);
  await screen.findByText("Anulada");
  expect(screen.getAllByRole("button", { name: /^Anular recepción/ })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: /^Anular recepción/ }));
  await waitFor(async () => expect((await deps.db.select().from(recepcion).where(eq(recepcion.id, viva!.id)))[0]!.anuladaEn).not.toBeNull());
  expect((await deps.db.select().from(stock).where(eq(stock.materialId, f.reg)))[0]!.cantidad).toBe(0);
  await waitFor(() => expect(screen.queryByRole("button", { name: /^Anular recepción/ })).toBeNull());
});

test("planta no ve el botón «Anular»", async () => {
  const { deps, pedidoId, compraId } = await conPedido("planta", true);
  await deps.db.insert(recepcion).values({ compraId: compraId!, cantidad: 3, registradoPor: "usuario-almacen" });
  montar(`/pedidos/${pedidoId}`);
  await screen.findByText(/Maderera Sur/);
  expect(screen.queryByRole("button", { name: /^Anular recepción/ })).toBeNull();
});

test("un doble clic en «Guardar compra» registra una sola compra", async () => {
  const { deps, pedidoId } = await conPedido("compras");
  montar(`/pedidos/${pedidoId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Registrar compra" }));
  fireEvent.input(screen.getByLabelText("Proveedor"), { target: { value: "Ferretería Lima" } });
  fireEvent.input(screen.getByLabelText("Cantidad comprada"), { target: { value: "5" } });
  fireEvent.input(screen.getByLabelText("Precio por unidad (S/)"), { target: { value: "3" } });
  const guardar = screen.getByRole("button", { name: "Guardar compra" });
  fireEvent.click(guardar);
  fireEvent.click(guardar);
  await waitFor(async () => expect(await deps.db.select().from(compra)).toHaveLength(1));
  await new Promise((r) => setTimeout(r, 100));
  expect(await deps.db.select().from(compra)).toHaveLength(1);
});

test("un doble clic en «Guardar recepción» registra una sola recepción", async () => {
  const { deps, pedidoId } = await conPedido("almacen", true);
  montar(`/pedidos/${pedidoId}`);
  fireEvent.click(await screen.findByRole("button", { name: /^Confirmar recepción/ }));
  fireEvent.input(screen.getByLabelText("Cantidad recibida"), { target: { value: "5" } });
  const guardar = screen.getByRole("button", { name: "Guardar recepción" });
  fireEvent.click(guardar);
  fireEvent.click(guardar);
  await waitFor(async () => expect(await deps.db.select().from(recepcion)).toHaveLength(1));
  await new Promise((r) => setTimeout(r, 100));
  expect(await deps.db.select().from(recepcion)).toHaveLength(1);
  expect((await deps.db.select().from(stock))[0]!.cantidad).toBe(5);
  // la pantalla manda una clave de reintento y el movimiento queda en el historial
  expect((await deps.db.select().from(recepcion))[0]!.clave).toMatch(/^[0-9a-f-]{36}$/);
  expect(await deps.db.select().from(movimientoStock)).toMatchObject([{ tipo: "recepcion", saldoDespues: 5, usuarioId: "usuario-almacen" }]);
});

test("un precio en blanco no se registra como cero: se avisa y no se envía nada", async () => {
  const { deps, pedidoId } = await conPedido("compras");
  montar(`/pedidos/${pedidoId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Registrar compra" }));
  fireEvent.input(screen.getByLabelText("Proveedor"), { target: { value: "Ferretería Lima" } });
  fireEvent.input(screen.getByLabelText("Cantidad comprada"), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar compra" }));
  await screen.findByText("Escribe el precio por unidad");
  expect(await deps.db.select().from(compra)).toHaveLength(0);
});

test("tras un error de la API la pantalla se recarga con los datos actuales", async () => {
  const { deps, pedidoId, lineaId } = await conPedido("compras");
  montar(`/pedidos/${pedidoId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Registrar compra" }));
  fireEvent.input(screen.getByLabelText("Proveedor"), { target: { value: "Ferretería Lima" } });
  fireEvent.input(screen.getByLabelText("Cantidad comprada"), { target: { value: "20" } });
  fireEvent.input(screen.getByLabelText("Precio por unidad (S/)"), { target: { value: "3" } });
  // Otra persona compra mientras tanto: este envío se rechaza y la pantalla debe mostrar lo nuevo.
  const [prov] = await deps.db.insert(proveedor).values({ nombre: "Otro", nombreNormalizado: "otro" }).returning();
  await deps.db.insert(compra).values({ lineaId, proveedorId: prov!.id, cantidad: 20, precioUnitario: 1, incluyeIgv: false, registradoPor: "usuario-compras" });
  fireEvent.click(screen.getByRole("button", { name: "Guardar compra" }));
  await screen.findByRole("alert");
  await screen.findByText(/Otro/);
});

test("«Anular» pregunta antes: si se cancela no se envía nada; si se acepta, se anula", async () => {
  const { deps, pedidoId, compraId, f } = await conPedido("almacen", true);
  await deps.db.insert(stock).values({ materialId: f.reg, color: "Negro", cantidad: 8 });
  const [viva] = await deps.db.insert(recepcion).values({ compraId: compraId!, cantidad: 8, registradoPor: "usuario-almacen" }).returning();
  const preguntas: string[] = [];
  let respuestaDelUsuario = false;
  window.confirm = (m?: string) => { preguntas.push(String(m)); return respuestaDelUsuario; };
  montar(`/pedidos/${pedidoId}`);
  fireEvent.click(await screen.findByRole("button", { name: /^Anular recepción/ }));
  expect(preguntas).toHaveLength(1);
  await new Promise((r) => setTimeout(r, 30));
  expect((await deps.db.select().from(recepcion).where(eq(recepcion.id, viva!.id)))[0]!.anuladaEn).toBeNull();
  respuestaDelUsuario = true;
  fireEvent.click(screen.getByRole("button", { name: /^Anular recepción/ }));
  await waitFor(async () => expect((await deps.db.select().from(recepcion).where(eq(recepcion.id, viva!.id)))[0]!.anuladaEn).not.toBeNull());
});

test("las cantidades por defecto no arrastran decimales de coma flotante, y una unidad entera pide números enteros", async () => {
  const { deps, f } = await conPedido("admin");
  const [cinta] = await deps.db.insert(material).values({ nombre: "Cinta de borde", tipo: "accesorio", unidadCompra: "metro", unidadConsumo: "metro", factorConversion: 1 }).returning();
  const [p] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen" }).returning();
  const [l] = await deps.db.insert(lineaPedido).values({ pedidoId: p!.id, materialId: cinta!.id, cantidad: 0.3 }).returning();
  const [prov] = await deps.db.insert(proveedor).values({ nombre: "Cintas SAC", nombreNormalizado: "cintas sac" }).returning();
  const [k] = await deps.db.insert(compra).values({ lineaId: l!.id, proveedorId: prov!.id, cantidad: 0.1, precioUnitario: 1, incluyeIgv: false, registradoPor: "usuario-compras" }).returning();
  await deps.db.insert(recepcion).values({ compraId: k!.id, cantidad: 0.02, registradoPor: "usuario-almacen" });
  montar(`/pedidos/${p!.id}`);
  fireEvent.click(await screen.findByRole("button", { name: "Registrar compra" }));
  const cantidadComprada = screen.getByLabelText("Cantidad comprada") as HTMLInputElement;
  expect(cantidadComprada.value).toBe("0.2"); // 0.3 - 0.1 = 0.19999999999999998
  expect(cantidadComprada.step).toBe("any");
  fireEvent.click(screen.getByRole("button", { name: /^Confirmar recepción/ }));
  expect((screen.getByLabelText("Cantidad recibida") as HTMLInputElement).value).toBe("0.08"); // 0.1 - 0.02 = 0.08000000000000002
  // el pedido de unidades enteras (regatones) pide enteros en compra y recepción
  const { pedidoId } = await (async () => {
    const [p2] = await deps.db.insert(pedido).values({ solicitadoPor: "usuario-almacen", rolSolicitante: "almacen" }).returning();
    const [l2] = await deps.db.insert(lineaPedido).values({ pedidoId: p2!.id, materialId: f.reg, cantidad: 20 }).returning();
    await deps.db.insert(compra).values({ lineaId: l2!.id, proveedorId: prov!.id, cantidad: 5, precioUnitario: 1, incluyeIgv: false, registradoPor: "usuario-compras" });
    return { pedidoId: p2!.id };
  })();
  cleanup();
  montar(`/pedidos/${pedidoId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Registrar compra" }));
  expect((screen.getByLabelText("Cantidad comprada") as HTMLInputElement).step).toBe("1");
  fireEvent.click(screen.getByRole("button", { name: /^Confirmar recepción/ }));
  expect((screen.getByLabelText("Cantidad recibida") as HTMLInputElement).step).toBe("1");
});

test("quien pidió puede cancelar un pedido sin compras (con confirmación) y corregir la cantidad; con compras ya no ofrece cancelar", async () => {
  const { deps, pedidoId, lineaId } = await conPedido("almacen");
  const preguntas: string[] = [];
  window.confirm = (m?: string) => { preguntas.push(String(m)); return true; };
  montar(`/pedidos/${pedidoId}`);
  fireEvent.click(await screen.findByRole("button", { name: /Corregir cantidad de Regatón/ }));
  fireEvent.input(screen.getByLabelText("Nueva cantidad de Regatón de PVC"), { target: { value: "25" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar cantidad" }));
  await waitFor(async () => expect((await deps.db.select().from(lineaPedido).where(eq(lineaPedido.id, lineaId)))[0]!.cantidad).toBe(25));
  fireEvent.click(await screen.findByRole("button", { name: "Cancelar pedido" }));
  expect(preguntas).toHaveLength(1);
  await waitFor(async () => expect((await deps.db.select().from(pedido).where(eq(pedido.id, pedidoId)))[0]!.anuladoEn).not.toBeNull());
  await screen.findByText(/Este pedido fue cancelado/);
  expect(screen.queryByRole("button", { name: "Cancelar pedido" })).toBeNull();
});

test("con una compra vigente no se ofrece cancelar el pedido; Compras puede anular la compra", async () => {
  const { deps, pedidoId, compraId } = await conPedido("compras", true);
  window.confirm = () => true;
  montar(`/pedidos/${pedidoId}`);
  await screen.findByText(/Maderera Sur/);
  expect(screen.queryByRole("button", { name: "Cancelar pedido" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Anular compra a Maderera Sur/ }));
  await waitFor(async () => expect((await deps.db.select().from(compra).where(eq(compra.id, compraId!)))[0]!.anuladaEn).not.toBeNull());
  await screen.findByText("Compra anulada");
});

test("ventas no ve ningún botón de corregir ni de cancelar", async () => {
  const { pedidoId } = await conPedido("ventas");
  montar(`/pedidos/${pedidoId}`);
  await screen.findByRole("heading", { name: "Pedido" });
  const texto = document.body.textContent ?? "";
  expect(texto).not.toMatch(/Cancelar pedido|Corregir cantidad|Anular compra|Quitar línea/);
});

test("compras agrega cotizaciones, ve «Más barata» y «Comprar con esta» llena el formulario de compra", async () => {
  const { deps, pedidoId, lineaId } = await conPedido("compras");
  montar(`/pedidos/${pedidoId}`);
  await screen.findByRole("heading", { name: "Pedido" });
  const cotizar = async (prov: string, precio: string, disp: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Agregar cotización" }));
    fireEvent.input(screen.getByLabelText("Proveedor de la cotización"), { target: { value: prov } });
    fireEvent.input(screen.getByLabelText("Precio cotizado (S/)"), { target: { value: precio } });
    fireEvent.input(screen.getByLabelText("Cantidad disponible"), { target: { value: disp } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cotización" }));
  };
  await cotizar("Ferretería Lima", "4", "50");
  await waitFor(async () => expect(await deps.db.select().from(cotizacion)).toHaveLength(1));
  await screen.findByText(/Ferretería Lima/);
  await cotizar("Maderera Sur", "3", "8");
  await waitFor(async () => expect(await deps.db.select().from(cotizacion)).toHaveLength(2));
  await screen.findByText("Más barata");
  fireEvent.click(await screen.findByRole("button", { name: "Comprar con la cotización de Maderera Sur" }));
  expect((screen.getByLabelText("Proveedor") as HTMLInputElement).value).toBe("Maderera Sur");
  expect((screen.getByLabelText("Cantidad comprada") as HTMLInputElement).value).toBe("8");
  expect((screen.getByLabelText("Precio por unidad (S/)") as HTMLInputElement).value).toBe("3");
  expect((await deps.db.select().from(cotizacion))[0]!.lineaId).toBe(lineaId);
});

test("ventas no ve nada de cotizaciones", async () => {
  const { deps, pedidoId, lineaId } = await conPedido("ventas");
  const [prov] = await deps.db.insert(proveedor).values({ nombre: "Maderera Sur", nombreNormalizado: "maderera sur" }).returning();
  await deps.db.insert(cotizacion).values({ lineaId, proveedorId: prov!.id, precioUnitario: 3, incluyeIgv: true, registradoPor: "usuario-compras" });
  montar(`/pedidos/${pedidoId}`);
  await screen.findByRole("heading", { name: "Pedido" });
  const texto = document.body.textContent ?? "";
  for (const palabra of [/cotiz/i, /Maderera/i, /historial de precios/i]) expect(texto).not.toMatch(palabra);
});

test("compras registra un pago parcial y el pedido muestra total, pagado y «Pagado en parte»", async () => {
  const { deps, pedidoId } = await conPedido("compras", true); // 20 × S/ 3.5 con IGV = S/ 70.00
  montar(`/pedidos/${pedidoId}`);
  await screen.findByText(/Total S\/ 70\.00 · Pagado S\/ 0\.00/);
  expect(screen.getByText("Sin pagar")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Registrar pago" }));
  fireEvent.input(screen.getByLabelText("Monto pagado (S/)"), { target: { value: "25" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar pago" }));
  await waitFor(async () => expect(await deps.db.select().from(pago)).toHaveLength(1));
  await screen.findByText("Pagado en parte");
  expect(screen.getByText(/Total S\/ 70\.00 · Pagado S\/ 25\.00/)).toBeTruthy();
  window.confirm = () => true;
  fireEvent.click(screen.getByRole("button", { name: "Anular pago de S/ 25.00" }));
  await screen.findByText("Sin pagar");
});

test("almacén sube un comprobante a una compra y queda «Por controlar»; no ve «Registrar pago»", async () => {
  const { deps, pedidoId } = await conPedido("almacen", true);
  montar(`/pedidos/${pedidoId}`);
  await screen.findByText("Sin comprobante");
  expect(screen.queryByRole("button", { name: "Registrar pago" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Subir comprobante" }));
  fireEvent.input(screen.getByLabelText("Número del comprobante"), { target: { value: "F001-55" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar comprobante" }));
  await waitFor(async () => expect(await deps.db.select().from(comprobante)).toHaveLength(1));
  await screen.findByText("Por controlar");
  expect(screen.getByText(/Factura F001-55/)).toBeTruthy();
});

test("ventas no ve pagos, comprobantes ni totales de la compra", async () => {
  const { pedidoId } = await conPedido("ventas", true);
  montar(`/pedidos/${pedidoId}`);
  await screen.findByRole("heading", { name: "Pedido" });
  const texto = document.body.textContent ?? "";
  for (const palabra of [/Pagado/, /comprobante/i, /Total S\//, /Registrar pago/]) expect(texto).not.toMatch(palabra);
});
