import { Hono } from "hono";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { compra, comprobante, comprobanteCompra, cotizacion, itemProyecto, lineaPedido, material, movimientoStock, pago, pedido, proveedor, proyecto, recepcion, stock, usuario } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { puedeVerPrecios } from "../../domain/permisos";
import { estadoPago, redondear2, totalCompra } from "../../domain/pagos";
import { masBarata, precioConIgv } from "../../domain/precios";
import { estadoLinea, estadoPedido, TOLERANCIA, validarCompra, validarRecepcion } from "../../domain/pedidos";
import { normalizarTexto } from "../../domain/texto";
import { esUnidadEntera } from "../../domain/unidades";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const Linea = z.object({
  materialId: z.string().min(1),
  color: z.string().trim().min(1).max(60).nullish(),
  cantidad: z.number().positive("La cantidad debe ser mayor que 0"),
  nota: z.string().trim().min(1).max(300).nullish(),
});
const Nuevo = z.object({
  proyectoId: z.string().min(1).nullish(),
  itemId: z.string().min(1).nullish(),
  nota: z.string().trim().min(1).max(300).nullish(),
  lineas: z.array(Linea).min(1, "El pedido necesita al menos una línea"),
});
const texto = (max: number) => z.string().trim().min(1).max(max).nullish();
const NuevaCompra = z.object({
  proveedor: z.union([
    z.object({ id: z.string().min(1) }),
    z.object({ nombre: z.string().trim().min(1, "El proveedor necesita nombre").max(120), contacto: texto(120), telefono: texto(40), enlace: texto(300), nota: texto(300) }),
  ]),
  cantidad: z.number(),
  precioUnitario: z.number().min(0, "El precio no puede ser negativo"),
  incluyeIgv: z.boolean(),
  fecha: z.coerce.date().nullish(),
});
/** `clave`: la pantalla manda una distinta por cada intento; si el mismo envío se repite, se devuelve la recepción ya creada en vez de sumar otra. */
const NuevaRecepcion = z.object({ cantidad: z.number(), fecha: z.coerce.date().nullish(), clave: z.string().trim().min(8).max(100).optional() });
const mensajeEntera = (nombre: string, unidad: string) => `${nombre} se cuenta en ${unidad}s completas: la cantidad debe ser un número entero`;
const ESTADOS = ["pedido", "en_compra", "recibido_parcial", "recibido", "anulado"] as const;
const Filtros = z.object({ estado: z.enum(ESTADOS).optional(), proyectoId: z.string().min(1).optional() });

/** Pedidos de materiales: Almacén y Planta los crean; el estado se calcula siempre de compras y recepciones. */
export function rutasPedidos({ db }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  /** Lo pedido, lo comprado y lo recibido (sin recepciones anuladas) de las líneas de los pedidos dados, en dos consultas agrupadas. */
  const totales = async (pedidoIds: string[]) => {
    const [compradas, recibidas] = await Promise.all([
      db.select({ lineaId: compra.lineaId, total: sql<number>`coalesce(sum(${compra.cantidad}), 0)` })
        .from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id))
        .where(and(inArray(lineaPedido.pedidoId, pedidoIds), isNull(compra.anuladaEn))).groupBy(compra.lineaId),
      db.select({ compraId: recepcion.compraId, total: sql<number>`coalesce(sum(${recepcion.cantidad}), 0)` })
        .from(recepcion).innerJoin(compra, eq(recepcion.compraId, compra.id)).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id))
        .where(and(inArray(lineaPedido.pedidoId, pedidoIds), isNull(recepcion.anuladaEn), isNull(compra.anuladaEn))).groupBy(recepcion.compraId),
    ]);
    return { compradas: new Map(compradas.map((f) => [f.lineaId, Number(f.total)])), recibidas: new Map(recibidas.map((f) => [f.compraId, Number(f.total)])) };
  };

  r.post("/pedidos", guardia("pedido.crear"), async (c) => {
    const datos = await leerCuerpo(c, Nuevo);
    if (datos.itemId && !datos.proyectoId) throw new ErrorDominio("Un pedido para un ítem necesita su proyecto");
    if (datos.proyectoId) {
      const [p] = await db.select({ id: proyecto.id }).from(proyecto).where(eq(proyecto.id, datos.proyectoId));
      if (!p) throw new ErrorDominio("Proyecto no encontrado", "no_encontrado");
    }
    if (datos.itemId) {
      const [it] = await db.select({ proyectoId: itemProyecto.proyectoId }).from(itemProyecto).where(eq(itemProyecto.id, datos.itemId));
      if (!it) throw new ErrorDominio("Ítem no encontrado", "no_encontrado");
      if (it.proyectoId !== datos.proyectoId) throw new ErrorDominio("El ítem no es de ese proyecto");
    }
    const ids = [...new Set(datos.lineas.map((l) => l.materialId))];
    const existentes = await db.select({ id: material.id, nombre: material.nombre, unidadCompra: material.unidadCompra }).from(material).where(inArray(material.id, ids));
    if (existentes.length !== ids.length) throw new ErrorDominio("Alguno de los materiales no existe");
    for (const l of datos.lineas) {
      const m = existentes.find((e) => e.id === l.materialId)!;
      if (esUnidadEntera(m.unidadCompra) && !Number.isInteger(l.cantidad)) throw new ErrorDominio(mensajeEntera(m.nombre, m.unidadCompra));
    }

    const u = c.get("usuario")!;
    const id = crypto.randomUUID();
    // Pedido y líneas se guardan juntos: si algo falla no queda un pedido a medias.
    await db.batch([
      db.insert(pedido).values({ id, solicitadoPor: u.id, rolSolicitante: u.rol as typeof pedido.$inferInsert.rolSolicitante, proyectoId: datos.proyectoId ?? null, itemId: datos.itemId ?? null, nota: datos.nota ?? null }),
      db.insert(lineaPedido).values(datos.lineas.map((l) => ({ pedidoId: id, materialId: l.materialId, color: l.color ?? null, cantidad: l.cantidad, nota: l.nota ?? null }))),
    ]);
    return c.json({ id }, 201);
  });

  r.get("/pedidos", requiereSesion, async (c) => {
    const f = Filtros.safeParse(c.req.query());
    if (!f.success) throw new ErrorDominio("Filtro no válido");
    const filas = await db.select({
      id: pedido.id, solicitante: usuario.nombre, proyectoId: pedido.proyectoId, proyecto: proyecto.nombre, creadoEn: pedido.creadoEn, anuladoEn: pedido.anuladoEn,
    }).from(pedido).innerJoin(usuario, eq(pedido.solicitadoPor, usuario.id)).leftJoin(proyecto, eq(pedido.proyectoId, proyecto.id))
      .where(f.data.proyectoId ? eq(pedido.proyectoId, f.data.proyectoId) : undefined)
      .orderBy(desc(pedido.creadoEn), desc(sql`pedido.rowid`));
    if (filas.length === 0) return c.json([]);
    const ids = filas.map((p) => p.id);
    const [lineas, compras, sumas] = await Promise.all([
      db.select({ id: lineaPedido.id, pedidoId: lineaPedido.pedidoId, cantidad: lineaPedido.cantidad }).from(lineaPedido).where(and(inArray(lineaPedido.pedidoId, ids), isNull(lineaPedido.anuladoEn))),
      db.select({ id: compra.id, lineaId: compra.lineaId }).from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id)).where(and(inArray(lineaPedido.pedidoId, ids), isNull(compra.anuladaEn))),
      totales(ids),
    ]);
    const { compradas, recibidas } = sumas;
    const recibidoDeLinea = new Map<string, number>();
    for (const k of compras) recibidoDeLinea.set(k.lineaId, (recibidoDeLinea.get(k.lineaId) ?? 0) + (recibidas.get(k.id) ?? 0));
    const estados = new Map<string, ReturnType<typeof estadoLinea>[]>();
    for (const l of lineas) estados.set(l.pedidoId, [...(estados.get(l.pedidoId) ?? []), estadoLinea(l.cantidad, compradas.get(l.id) ?? 0, recibidoDeLinea.get(l.id) ?? 0)]);
    const lista = filas.map((p) => ({ id: p.id, solicitante: p.solicitante, proyectoId: p.proyectoId, proyecto: p.proyecto, motivo: p.proyectoId ? "proyecto" as const : "stock" as const, creadoEn: p.creadoEn, estado: p.anuladoEn ? "anulado" as const : estadoPedido(estados.get(p.id) ?? []) }));
    return c.json(f.data.estado ? lista.filter((p) => p.estado === f.data.estado) : lista);
  });

  r.get("/pedidos/:id", requiereSesion, async (c) => {
    const verPrecios = puedeVerPrecios(c.get("usuario")!.rol);
    const [p] = await db.select({
      id: pedido.id, solicitante: usuario.nombre, proyectoId: pedido.proyectoId, proyecto: proyecto.nombre, itemId: pedido.itemId, nota: pedido.nota, creadoEn: pedido.creadoEn, anuladoEn: pedido.anuladoEn,
    }).from(pedido).innerJoin(usuario, eq(pedido.solicitadoPor, usuario.id)).leftJoin(proyecto, eq(pedido.proyectoId, proyecto.id)).where(eq(pedido.id, c.req.param("id")));
    if (!p) throw new ErrorDominio("Pedido no encontrado", "no_encontrado");
    // Todo lo del pedido se lee a la vez. Cotizaciones, pagos y comprobantes son solo para quien ve precios: a los demás ni se les consultan.
    // Las recepciones vienen todas (también las anuladas, marcadas) para poder anular una; solo viajan dentro de `compras`.
    const comprasDelPedido = db.select({ id: compra.id }).from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id)).where(eq(lineaPedido.pedidoId, p.id));
    const [lineas, compras, sumas, cotizaciones, recepciones, pagos, comprobantes] = await Promise.all([
      db.select({
        id: lineaPedido.id, materialId: material.id, material: material.nombre, unidad: material.unidadCompra, color: lineaPedido.color, cantidad: lineaPedido.cantidad, nota: lineaPedido.nota,
      }).from(lineaPedido).innerJoin(material, eq(lineaPedido.materialId, material.id)).where(and(eq(lineaPedido.pedidoId, p.id), isNull(lineaPedido.anuladoEn))).orderBy(sql`linea_pedido.rowid`),
      db.select({
        id: compra.id, lineaId: compra.lineaId, proveedorId: proveedor.id, proveedor: proveedor.nombre, cantidad: compra.cantidad, precioUnitario: compra.precioUnitario, incluyeIgv: compra.incluyeIgv, fecha: compra.fecha, anuladaEn: compra.anuladaEn,
      }).from(compra).innerJoin(proveedor, eq(compra.proveedorId, proveedor.id)).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id))
        .where(eq(lineaPedido.pedidoId, p.id)).orderBy(sql`compra.rowid`),
      totales([p.id]),
      (!verPrecios ? [] : db.select({
        id: cotizacion.id, lineaId: cotizacion.lineaId, proveedor: proveedor.nombre, precioUnitario: cotizacion.precioUnitario, incluyeIgv: cotizacion.incluyeIgv,
        cantidadDisponible: cotizacion.cantidadDisponible, plazoDias: cotizacion.plazoDias, referencia: cotizacion.referencia, fecha: cotizacion.fecha,
      }).from(cotizacion).innerJoin(proveedor, eq(cotizacion.proveedorId, proveedor.id)).innerJoin(lineaPedido, eq(cotizacion.lineaId, lineaPedido.id))
        .where(and(eq(lineaPedido.pedidoId, p.id), isNull(cotizacion.anuladaEn))).orderBy(sql`cotizacion.rowid`)),
      db.select({ id: recepcion.id, compraId: recepcion.compraId, cantidad: recepcion.cantidad, fecha: recepcion.fecha, anuladaEn: recepcion.anuladaEn })
        .from(recepcion).where(inArray(recepcion.compraId, comprasDelPedido)).orderBy(sql`recepcion.rowid`),
      (!verPrecios ? [] : db.select({ id: pago.id, compraId: pago.compraId, monto: pago.monto, fecha: pago.fecha, medio: pago.medio, nota: pago.nota })
        .from(pago).where(and(inArray(pago.compraId, comprasDelPedido), isNull(pago.anuladoEn))).orderBy(sql`pago.rowid`)),
      (!verPrecios ? [] : db.select({ compraId: comprobanteCompra.compraId, id: comprobante.id, tipo: comprobante.tipo, numero: comprobante.numero, monto: comprobante.monto, estado: comprobante.estado, archivoId: comprobante.archivoId })
        .from(comprobanteCompra).innerJoin(comprobante, eq(comprobanteCompra.comprobanteId, comprobante.id)).where(and(inArray(comprobanteCompra.compraId, comprasDelPedido), isNull(comprobante.anuladoEn)))),
    ]);
    const { recibidas } = sumas;

    const salida = lineas.map((l) => {
      const suyas = compras.filter((k) => k.lineaId === l.id);
      const vigentes = suyas.filter((k) => k.anuladaEn === null);
      const comprado = vigentes.reduce((s, k) => s + k.cantidad, 0);
      const recibido = vigentes.reduce((s, k) => s + (recibidas.get(k.id) ?? 0), 0);
      const base = { ...l, estado: estadoLinea(l.cantidad, comprado, recibido), comprado, recibido };
      // Quien no ve precios no recibe ni la clave `compras`: ni proveedor, ni precio, ni monto.
      const cotizadas = cotizaciones.filter((q) => q.lineaId === l.id);
      const mejor = masBarata(cotizadas);
      return verPrecios
        ? { ...base, cotizaciones: cotizadas.map((q, i) => ({ id: q.id, proveedor: q.proveedor, precioUnitario: q.precioUnitario, incluyeIgv: q.incluyeIgv, precioConIgv: precioConIgv(q.precioUnitario, q.incluyeIgv),
            cantidadDisponible: q.cantidadDisponible, plazoDias: q.plazoDias, referencia: q.referencia, fecha: q.fecha, masBarata: i === mejor && cotizadas.length > 1 })),
          compras: suyas.map((k) => {
            const suyosPagos = pagos.filter((x) => x.compraId === k.id);
            const total = totalCompra(k.cantidad, k.precioUnitario, k.incluyeIgv);
            const pagado = redondear2(suyosPagos.reduce((s, x) => s + x.monto, 0));
            return { total, pagado, estadoPago: estadoPago(total, pagado), pagos: suyosPagos.map(({ compraId: _c, ...x }) => x), comprobantes: comprobantes.filter((x) => x.compraId === k.id).map(({ compraId: _c, ...x }) => x),
          id: k.id, anulada: k.anuladaEn !== null, proveedorId: k.proveedorId, proveedor: k.proveedor, cantidad: k.cantidad, precioUnitario: k.precioUnitario, incluyeIgv: k.incluyeIgv, fecha: k.fecha, recibido: recibidas.get(k.id) ?? 0,
          recepciones: recepciones.filter((x) => x.compraId === k.id).map((x) => ({ id: x.id, cantidad: x.cantidad, fecha: x.fecha, anulada: x.anuladaEn !== null })) }; }) }
        : base;
    });
    const { anuladoEn, ...cabecera } = p;
    return c.json({ ...cabecera, motivo: p.proyectoId ? "proyecto" : "stock", estado: anuladoEn ? "anulado" : estadoPedido(salida.map((l) => l.estado)), lineas: salida });
  });

  r.post("/pedidos/lineas/:lineaId/compras", guardia("compra.registrar"), async (c) => {
    const datos = await leerCuerpo(c, NuevaCompra);
    const [linea] = await db.select({ id: lineaPedido.id, cantidad: lineaPedido.cantidad, nombre: material.nombre, unidadCompra: material.unidadCompra })
      .from(lineaPedido).innerJoin(pedido, eq(lineaPedido.pedidoId, pedido.id)).innerJoin(material, eq(lineaPedido.materialId, material.id))
      .where(and(eq(lineaPedido.id, c.req.param("lineaId")), isNull(lineaPedido.anuladoEn), isNull(pedido.anuladoEn)));
    if (!linea) throw new ErrorDominio("Línea de pedido no encontrada", "no_encontrado");
    if (esUnidadEntera(linea.unidadCompra) && !Number.isInteger(datos.cantidad)) throw new ErrorDominio(mensajeEntera(linea.nombre, linea.unidadCompra));
    const [{ total }] = await db.select({ total: sql<number>`coalesce(sum(${compra.cantidad}), 0)` }).from(compra).where(and(eq(compra.lineaId, linea.id), isNull(compra.anuladaEn))) as [{ total: number }];
    validarCompra(linea.cantidad, Number(total), datos.cantidad);

    // La suma se vuelve a comprobar dentro de los propios INSERT: dos compras a la vez no pueden pasar de lo pedido. El proveedor nuevo y la compra
    // van en un solo lote, ambos con la misma condición: si la compra se rechaza, tampoco queda el proveedor.
    const cabe = sql`(select coalesce(sum(cantidad), 0) from compra where linea_id = ${linea.id} and anulada_en is null) + ${datos.cantidad} <= ${linea.cantidad} + 1e-9`;
    const nuevoProveedor = "nombre" in datos.proveedor ? datos.proveedor : null;
    const clave = nuevoProveedor ? normalizarTexto(nuevoProveedor.nombre) : null;
    if (!nuevoProveedor) {
      const [p] = await db.select({ id: proveedor.id }).from(proveedor).where(eq(proveedor.id, (datos.proveedor as { id: string }).id));
      if (!p) throw new ErrorDominio("Proveedor no encontrado", "no_encontrado");
    }
    const proveedorId = nuevoProveedor ? sql`(select id from proveedor where nombre_normalizado = ${clave})` : sql`${(datos.proveedor as { id: string }).id}`;
    const crearProveedor = nuevoProveedor && db.insert(proveedor).select(sql`select ${crypto.randomUUID()}, ${nuevoProveedor.nombre}, ${clave}, ${nuevoProveedor.contacto ?? null}, ${nuevoProveedor.telefono ?? null}, ${nuevoProveedor.enlace ?? null}, ${nuevoProveedor.nota ?? null}, ${Date.now()}
      where ${cabe} and not exists (select 1 from proveedor where nombre_normalizado = ${clave})`);
    const id = crypto.randomUUID();
    const insertarCompra = db.insert(compra).select(sql`select ${id}, ${linea.id}, ${proveedorId}, ${datos.cantidad}, ${datos.precioUnitario}, ${datos.incluyeIgv ? 1 : 0}, ${(datos.fecha ?? new Date()).getTime()}, ${c.get("usuario")!.id}, null, null, ${Date.now()}
      where ${cabe}`).returning({ id: compra.id });
    const resultados = await db.batch(crearProveedor ? [crearProveedor, insertarCompra] : [insertarCompra]);
    const creada = resultados[resultados.length - 1] as { id: string }[];
    if (creada.length === 0) throw new ErrorDominio("La línea cambió mientras registrabas. Recarga y revisa cuánto falta por comprar.", "conflicto");
    return c.json({ id }, 201);
  });

  /** Compra con su línea y material, y la fila de stock que le corresponde (color comparado sin mayúsculas ni tildes), si ya existe. */
  const contextoDeCompra = async (compraId: string) => {
    const [k] = await db.select({ cantidad: compra.cantidad, color: lineaPedido.color, materialId: material.id, nombre: material.nombre, unidadCompra: material.unidadCompra })
      .from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id)).innerJoin(material, eq(lineaPedido.materialId, material.id)).where(and(eq(compra.id, compraId), isNull(compra.anuladaEn)));
    if (!k) throw new ErrorDominio("Compra no encontrada", "no_encontrado");
    const filas = await db.select().from(stock).where(eq(stock.materialId, k.materialId));
    return { ...k, fila: filas.find((s) => normalizarTexto(s.color ?? "") === normalizarTexto(k.color ?? "")) };
  };

  r.post("/compras/:compraId/recepciones", guardia("recepcion.registrar"), async (c) => {
    const datos = await leerCuerpo(c, NuevaRecepcion);
    const compraId = c.req.param("compraId");
    const yaRegistrada = async () => datos.clave === undefined ? undefined
      : (await db.select({ id: recepcion.id }).from(recepcion).where(and(eq(recepcion.compraId, compraId), eq(recepcion.clave, datos.clave))))[0];
    // Un reintento del mismo envío (por ejemplo, tras perder la conexión) devuelve lo ya registrado, aunque ahora la compra esté completa.
    const repetida = await yaRegistrada();
    if (repetida) return c.json({ id: repetida.id, repetida: true }, 200);
    const k = await contextoDeCompra(compraId);
    if (esUnidadEntera(k.unidadCompra) && !Number.isInteger(datos.cantidad)) {
      throw new ErrorDominio(mensajeEntera(k.nombre, k.unidadCompra));
    }
    const [{ total }] = await db.select({ total: sql<number>`coalesce(sum(${recepcion.cantidad}), 0)` }).from(recepcion)
      .where(and(eq(recepcion.compraId, compraId), isNull(recepcion.anuladaEn))) as [{ total: number }];
    validarRecepcion(k.cantidad, Number(total), datos.cantidad);

    // Recepción, aumento de stock y movimiento van en un solo lote. La suma se vuelve a comprobar dentro del INSERT (dos recepciones a la vez no pueden
    // pasar de lo comprado) y el stock y el movimiento solo cambian si esa fila se insertó.
    const id = crypto.randomUUID();
    const clave = datos.clave ?? null;
    const cabe = sql`(select coalesce(sum(cantidad), 0) from recepcion where compra_id = ${compraId} and anulada_en is null) + ${datos.cantidad} <= ${k.cantidad} + ${TOLERANCIA}`;
    const insertada = sql`exists (select 1 from recepcion where id = ${id})`;
    const ahora = Date.now();
    const insertarRecepcion = db.insert(recepcion).select(sql`select ${id}, ${compraId}, ${datos.cantidad}, ${(datos.fecha ?? new Date()).getTime()}, ${c.get("usuario")!.id}, null, null, ${ahora}, ${clave}
      where ${cabe}`).returning({ id: recepcion.id });
    const color = k.color ?? "";
    const nuevaFilaId = crypto.randomUUID();
    const mismoColor = sql`lower(coalesce(color, '')) = lower(${color})`;
    const sumarStock = k.fila
      ? [db.update(stock).set({ cantidad: sql`${stock.cantidad} + ${datos.cantidad}`, revision: sql`${stock.revision} + 1` }).where(and(eq(stock.id, k.fila.id), insertada))]
      : [
        // Sin fila: se crea con la cantidad recibida, solo si la recepción se insertó y no apareció otra del mismo color mientras tanto.
        // Ambos lados de la comparación usan lower() de SQL, así que colores con tilde coinciden consigo mismos.
        db.insert(stock).select(sql`select ${nuevaFilaId}, ${k.materialId}, ${k.color ?? null}, ${datos.cantidad}, ${ahora}, 0
          where ${insertada} and not exists (select 1 from stock where material_id = ${k.materialId} and ${mismoColor})`),
        // Si la fila ya existía (otra apareció en medio), se suma sobre ella; la recién creada se excluye para no sumar dos veces.
        db.update(stock).set({ cantidad: sql`${stock.cantidad} + ${datos.cantidad}`, revision: sql`${stock.revision} + 1` })
          .where(and(eq(stock.materialId, k.materialId), sql`lower(coalesce(${stock.color}, '')) = lower(${color})`, sql`${stock.id} <> ${nuevaFilaId}`, insertada)),
      ];
    // El saldo de después se lee del propio stock ya actualizado; el de antes es ese menos lo recibido (sin dato si la fila no existía).
    const saldoDespues = sql`(select cantidad from stock where material_id = ${k.materialId} and ${mismoColor})`;
    const registrarMovimiento = db.insert(movimientoStock).select(sql`select ${crypto.randomUUID()}, ${k.materialId}, ${k.color ?? null}, 'recepcion', ${k.fila ? sql`${saldoDespues} - ${datos.cantidad}` : sql`null`}, ${saldoDespues}, ${c.get("usuario")!.id}, ${id}, ${compraId}, ${ahora}
      where ${insertada}`);
    let creada: { id: string }[];
    try {
      [creada] = (await db.batch([insertarRecepcion, ...sumarStock, registrarMovimiento])) as unknown as [{ id: string }[]];
    } catch (e) {
      // Dos envíos con la misma clave a la vez: el índice único deja pasar uno; el otro recibe lo mismo que el primero.
      const ganadora = await yaRegistrada();
      if (ganadora) return c.json({ id: ganadora.id, repetida: true }, 200);
      throw e;
    }
    if (creada.length === 0) {
      const ganadora = await yaRegistrada();
      if (ganadora) return c.json({ id: ganadora.id, repetida: true }, 200);
      throw new ErrorDominio("La compra cambió mientras registrabas. Recarga y revisa cuánto falta por recibir.", "conflicto");
    }
    return c.json({ id }, 201);
  });

  // Anular una recepción equivocada: deja de contar y resta del stock lo que había sumado; si ya se consumió, se rechaza.
  r.delete("/recepciones/:id", guardia("recepcion.registrar"), async (c) => {
    const [rec] = await db.select().from(recepcion).where(eq(recepcion.id, c.req.param("id")));
    if (!rec) throw new ErrorDominio("Recepción no encontrada", "no_encontrado");
    if (rec.anuladaEn) throw new ErrorDominio("Esta recepción ya estaba anulada", "conflicto");
    const { fila } = await contextoDeCompra(rec.compraId);
    if (!fila || fila.cantidad < rec.cantidad - TOLERANCIA) throw new ErrorDominio("El stock actual es menor que lo recibido: ya se usó. Ajusta el stock a mano si corresponde.", "conflicto");

    // La anulación comprueba dentro de la sentencia que siga vigente y que el stock alcance; la resta solo ocurre si esa fila cambió
    // (changes() cuenta las filas de la sentencia anterior del lote), así dos anulaciones a la vez restan una sola vez.
    const ahora = new Date();
    const [anulada] = await db.batch([
      db.update(recepcion).set({ anuladaEn: ahora, anuladaPor: c.get("usuario")!.id })
        .where(and(eq(recepcion.id, rec.id), isNull(recepcion.anuladaEn), sql`(select cantidad from stock where id = ${fila.id}) >= ${rec.cantidad} - ${TOLERANCIA}`)).returning({ id: recepcion.id }),
      db.update(stock).set({ cantidad: sql`max(0, ${stock.cantidad} - ${rec.cantidad})`, revision: sql`${stock.revision} + 1` }).where(and(eq(stock.id, fila.id), sql`changes() > 0`)),
      // changes() ahora cuenta la fila de stock que acaba de cambiar: el movimiento solo se escribe si la resta ocurrió.
      db.insert(movimientoStock).select(sql`select ${crypto.randomUUID()}, ${fila.materialId}, ${fila.color}, 'anulacion_recepcion', (select cantidad from stock where id = ${fila.id}) + ${rec.cantidad}, (select cantidad from stock where id = ${fila.id}), ${c.get("usuario")!.id}, ${rec.id}, ${rec.compraId}, ${ahora.getTime()}
        where changes() > 0`),
    ]);
    if ((anulada as { id: string }[]).length === 0) throw new ErrorDominio("La recepción o el stock cambiaron mientras anulabas. Recarga y revisa.", "conflicto");
    return c.json({ id: rec.id, anulada: true });
  });

  /** Lo pedido que todavía no se recibió de este material y color (pedidos vigentes), más el stock de Almacén: para avisar antes de pedir otra vez lo mismo. No lleva precios ni proveedores. */
  r.get("/pedidos-pendientes-de-material", requiereSesion, async (c) => {
    const f = z.object({ materialId: z.string().min(1), color: z.string().trim().optional() }).safeParse(c.req.query());
    if (!f.success) throw new ErrorDominio("Falta el material");
    const color = normalizarTexto(f.data.color ?? "");
    const lineas = await db.select({ id: lineaPedido.id, pedidoId: lineaPedido.pedidoId, color: lineaPedido.color, cantidad: lineaPedido.cantidad, solicitante: usuario.nombre, proyecto: proyecto.nombre, creadoEn: pedido.creadoEn })
      .from(lineaPedido).innerJoin(pedido, eq(lineaPedido.pedidoId, pedido.id)).innerJoin(usuario, eq(pedido.solicitadoPor, usuario.id)).leftJoin(proyecto, eq(pedido.proyectoId, proyecto.id))
      .where(and(eq(lineaPedido.materialId, f.data.materialId), isNull(lineaPedido.anuladoEn), isNull(pedido.anuladoEn))).orderBy(desc(pedido.creadoEn));
    const delColor = lineas.filter((l) => normalizarTexto(l.color ?? "") === color);
    const ids = [...new Set(delColor.map((l) => l.pedidoId))];
    const { compradas, recibidas } = ids.length ? await totales(ids) : { compradas: new Map<string, number>(), recibidas: new Map<string, number>() };
    const compras = ids.length ? await db.select({ id: compra.id, lineaId: compra.lineaId }).from(compra).where(and(inArray(compra.lineaId, delColor.map((l) => l.id)), isNull(compra.anuladaEn))) : [];
    const recibidoDe = (lineaId: string) => compras.filter((k) => k.lineaId === lineaId).reduce((t, k) => t + (recibidas.get(k.id) ?? 0), 0);
    const pendientes = delColor.map((l) => {
      const comprado = compradas.get(l.id) ?? 0;
      const recibido = recibidoDe(l.id);
      return { pedidoId: l.pedidoId, solicitante: l.solicitante, proyecto: l.proyecto, creadoEn: l.creadoEn, pedido: l.cantidad, comprado, recibido, porRecibir: Math.max(0, l.cantidad - recibido) };
    }).filter((l) => l.porRecibir > TOLERANCIA);
    const filas = await db.select({ color: stock.color, cantidad: stock.cantidad }).from(stock).where(eq(stock.materialId, f.data.materialId));
    const enStock = filas.find((s) => normalizarTexto(s.color ?? "") === color)?.cantidad ?? null;
    return c.json({ pendientes, enStock });
  });

  /** Cuánto se compró (compras vigentes) de cada línea del pedido. */
  const compradoPorLinea = async (lineaIds: string[]) => {
    if (lineaIds.length === 0) return new Map<string, number>();
    const f = await db.select({ lineaId: compra.lineaId, total: sql<number>`coalesce(sum(${compra.cantidad}), 0)` }).from(compra)
      .where(and(inArray(compra.lineaId, lineaIds), isNull(compra.anuladaEn))).groupBy(compra.lineaId);
    return new Map(f.map((x) => [x.lineaId, Number(x.total)]));
  };

  // Cancelar un pedido equivocado: se marca, no se borra. Solo si nada se compró (quien compró anula primero sus compras).
  r.delete("/pedidos/:id", guardia("pedido.corregir"), async (c) => {
    const [p] = await db.select({ id: pedido.id, anuladoEn: pedido.anuladoEn }).from(pedido).where(eq(pedido.id, c.req.param("id")));
    if (!p) throw new ErrorDominio("Pedido no encontrado", "no_encontrado");
    if (p.anuladoEn) throw new ErrorDominio("Este pedido ya estaba cancelado", "conflicto");
    // La condición se vuelve a comprobar dentro del UPDATE: una compra que entre a la vez impide la cancelación.
    const [hecha] = await db.batch([db.update(pedido).set({ anuladoEn: new Date(), anuladoPor: c.get("usuario")!.id })
      .where(and(eq(pedido.id, p.id), isNull(pedido.anuladoEn), sql`not exists (select 1 from compra k join linea_pedido l on l.id = k.linea_id where l.pedido_id = ${p.id} and k.anulada_en is null)`)).returning({ id: pedido.id })]);
    if ((hecha as { id: string }[]).length === 0) throw new ErrorDominio("El pedido ya tiene compras. Pídele a Compras que las anule primero.", "conflicto");
    return c.json({ id: p.id, anulado: true });
  });

  // Quitar una línea equivocada. Si era la última, se cancela el pedido entero.
  r.delete("/pedidos/lineas/:lineaId", guardia("pedido.corregir"), async (c) => {
    const [l] = await db.select({ id: lineaPedido.id, pedidoId: lineaPedido.pedidoId, anuladoEn: lineaPedido.anuladoEn, pedidoAnulado: pedido.anuladoEn })
      .from(lineaPedido).innerJoin(pedido, eq(lineaPedido.pedidoId, pedido.id)).where(eq(lineaPedido.id, c.req.param("lineaId")));
    if (!l || l.pedidoAnulado) throw new ErrorDominio("Línea de pedido no encontrada", "no_encontrado");
    if (l.anuladoEn) throw new ErrorDominio("Esta línea ya estaba quitada", "conflicto");
    const [{ otras }] = await db.select({ otras: sql<number>`count(*)` }).from(lineaPedido).where(and(eq(lineaPedido.pedidoId, l.pedidoId), isNull(lineaPedido.anuladoEn), sql`${lineaPedido.id} <> ${l.id}`)) as [{ otras: number }];
    if (Number(otras) === 0) throw new ErrorDominio("Es la única línea del pedido: cancela el pedido entero.", "conflicto");
    const [hecha] = await db.batch([db.update(lineaPedido).set({ anuladoEn: new Date(), anuladoPor: c.get("usuario")!.id })
      .where(and(eq(lineaPedido.id, l.id), isNull(lineaPedido.anuladoEn), sql`not exists (select 1 from compra where linea_id = ${l.id} and anulada_en is null)`)).returning({ id: lineaPedido.id })]);
    if ((hecha as { id: string }[]).length === 0) throw new ErrorDominio("La línea ya tiene compras. Pídele a Compras que las anule primero.", "conflicto");
    return c.json({ id: l.id, anulada: true });
  });

  // Corregir la cantidad de una línea: no puede bajar de lo ya comprado.
  r.patch("/pedidos/lineas/:lineaId", guardia("pedido.corregir"), async (c) => {
    const { cantidad } = await leerCuerpo(c, z.object({ cantidad: z.number().positive("La cantidad debe ser mayor que 0") }));
    const [l] = await db.select({ id: lineaPedido.id, anuladoEn: lineaPedido.anuladoEn, pedidoAnulado: pedido.anuladoEn, nombre: material.nombre, unidadCompra: material.unidadCompra })
      .from(lineaPedido).innerJoin(pedido, eq(lineaPedido.pedidoId, pedido.id)).innerJoin(material, eq(lineaPedido.materialId, material.id)).where(eq(lineaPedido.id, c.req.param("lineaId")));
    if (!l || l.pedidoAnulado || l.anuladoEn) throw new ErrorDominio("Línea de pedido no encontrada", "no_encontrado");
    if (esUnidadEntera(l.unidadCompra) && !Number.isInteger(cantidad)) throw new ErrorDominio(mensajeEntera(l.nombre, l.unidadCompra));
    const comprado = (await compradoPorLinea([l.id])).get(l.id) ?? 0;
    if (cantidad < comprado - TOLERANCIA) throw new ErrorDominio(`Ya se compraron ${comprado}: la cantidad no puede ser menor. Pídele a Compras que anule una compra.`, "conflicto");
    const [hecha] = await db.batch([db.update(lineaPedido).set({ cantidad })
      .where(and(eq(lineaPedido.id, l.id), isNull(lineaPedido.anuladoEn), sql`(select coalesce(sum(cantidad), 0) from compra where linea_id = ${l.id} and anulada_en is null) <= ${cantidad} + ${TOLERANCIA}`)).returning({ id: lineaPedido.id })]);
    if ((hecha as { id: string }[]).length === 0) throw new ErrorDominio("La línea cambió mientras corregías. Recarga y revisa.", "conflicto");
    return c.json({ id: l.id, cantidad });
  });

  // Anular una compra equivocada (proveedor, precio o cantidad mal puestos): deja de contar. Solo si no tiene recepciones vigentes.
  r.delete("/compras/:id", guardia("compra.registrar"), async (c) => {
    const [k] = await db.select({ id: compra.id, anuladaEn: compra.anuladaEn }).from(compra).where(eq(compra.id, c.req.param("id")));
    if (!k) throw new ErrorDominio("Compra no encontrada", "no_encontrado");
    if (k.anuladaEn) throw new ErrorDominio("Esta compra ya estaba anulada", "conflicto");
    const [hecha] = await db.batch([db.update(compra).set({ anuladaEn: new Date(), anuladaPor: c.get("usuario")!.id })
      .where(and(eq(compra.id, k.id), isNull(compra.anuladaEn), sql`not exists (select 1 from recepcion where compra_id = ${k.id} and anulada_en is null)`, sql`not exists (select 1 from pago where compra_id = ${k.id} and anulado_en is null)`)).returning({ id: compra.id })]);
    if ((hecha as { id: string }[]).length === 0) throw new ErrorDominio("La compra ya tiene mercadería recibida o pagos registrados. Anula primero la recepción y los pagos.", "conflicto");
    return c.json({ id: k.id, anulada: true });
  });

  r.get("/proveedores", requiereSesion, async (c) => {
    if (!puedeVerPrecios(c.get("usuario")!.rol)) throw new ErrorDominio("No tienes permiso para ver proveedores", "prohibido");
    return c.json(await db.select().from(proveedor).orderBy(proveedor.nombreNormalizado));
  });

  return r;
}
