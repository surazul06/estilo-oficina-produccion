import { Hono } from "hono";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { compra, itemProyecto, lineaPedido, material, pedido, proveedor, proyecto, recepcion, stock, usuario } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { puedeVerPrecios } from "../../domain/permisos";
import { estadoLinea, estadoPedido, TOLERANCIA, validarCompra, validarRecepcion, type EstadoPedido } from "../../domain/pedidos";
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
const NuevaRecepcion = z.object({ cantidad: z.number(), fecha: z.coerce.date().nullish() });
const mensajeEntera = (nombre: string, unidad: string) => `${nombre} se cuenta en ${unidad}s completas: la cantidad debe ser un número entero`;
const ESTADOS = ["pedido", "en_compra", "recibido_parcial", "recibido"] as const satisfies readonly EstadoPedido[];
const Filtros = z.object({ estado: z.enum(ESTADOS).optional(), proyectoId: z.string().min(1).optional() });

/** Pedidos de materiales: Almacén y Planta los crean; el estado se calcula siempre de compras y recepciones. */
export function rutasPedidos({ db }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  /** Lo pedido, lo comprado y lo recibido (sin recepciones anuladas) de las líneas de los pedidos dados, en dos consultas agrupadas. */
  const totales = async (pedidoIds: string[]) => {
    const compradas = await db.select({ lineaId: compra.lineaId, total: sql<number>`coalesce(sum(${compra.cantidad}), 0)` })
      .from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id))
      .where(inArray(lineaPedido.pedidoId, pedidoIds)).groupBy(compra.lineaId);
    const recibidas = await db.select({ compraId: recepcion.compraId, total: sql<number>`coalesce(sum(${recepcion.cantidad}), 0)` })
      .from(recepcion).innerJoin(compra, eq(recepcion.compraId, compra.id)).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id))
      .where(and(inArray(lineaPedido.pedidoId, pedidoIds), isNull(recepcion.anuladaEn))).groupBy(recepcion.compraId);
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
      id: pedido.id, solicitante: usuario.nombre, proyectoId: pedido.proyectoId, proyecto: proyecto.nombre, creadoEn: pedido.creadoEn,
    }).from(pedido).innerJoin(usuario, eq(pedido.solicitadoPor, usuario.id)).leftJoin(proyecto, eq(pedido.proyectoId, proyecto.id))
      .where(f.data.proyectoId ? eq(pedido.proyectoId, f.data.proyectoId) : undefined)
      .orderBy(desc(pedido.creadoEn), desc(sql`pedido.rowid`));
    if (filas.length === 0) return c.json([]);
    const ids = filas.map((p) => p.id);
    const lineas = await db.select({ id: lineaPedido.id, pedidoId: lineaPedido.pedidoId, cantidad: lineaPedido.cantidad }).from(lineaPedido).where(inArray(lineaPedido.pedidoId, ids));
    const compras = await db.select({ id: compra.id, lineaId: compra.lineaId }).from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id)).where(inArray(lineaPedido.pedidoId, ids));
    const { compradas, recibidas } = await totales(ids);
    const recibidoDeLinea = new Map<string, number>();
    for (const k of compras) recibidoDeLinea.set(k.lineaId, (recibidoDeLinea.get(k.lineaId) ?? 0) + (recibidas.get(k.id) ?? 0));
    const estados = new Map<string, ReturnType<typeof estadoLinea>[]>();
    for (const l of lineas) estados.set(l.pedidoId, [...(estados.get(l.pedidoId) ?? []), estadoLinea(l.cantidad, compradas.get(l.id) ?? 0, recibidoDeLinea.get(l.id) ?? 0)]);
    const lista = filas.map((p) => ({ id: p.id, solicitante: p.solicitante, proyectoId: p.proyectoId, proyecto: p.proyecto, motivo: p.proyectoId ? "proyecto" as const : "stock" as const, creadoEn: p.creadoEn, estado: estadoPedido(estados.get(p.id) ?? []) }));
    return c.json(f.data.estado ? lista.filter((p) => p.estado === f.data.estado) : lista);
  });

  r.get("/pedidos/:id", requiereSesion, async (c) => {
    const verPrecios = puedeVerPrecios(c.get("usuario")!.rol);
    const [p] = await db.select({
      id: pedido.id, solicitante: usuario.nombre, proyectoId: pedido.proyectoId, proyecto: proyecto.nombre, itemId: pedido.itemId, nota: pedido.nota, creadoEn: pedido.creadoEn,
    }).from(pedido).innerJoin(usuario, eq(pedido.solicitadoPor, usuario.id)).leftJoin(proyecto, eq(pedido.proyectoId, proyecto.id)).where(eq(pedido.id, c.req.param("id")));
    if (!p) throw new ErrorDominio("Pedido no encontrado", "no_encontrado");
    const lineas = await db.select({
      id: lineaPedido.id, material: material.nombre, unidad: material.unidadCompra, color: lineaPedido.color, cantidad: lineaPedido.cantidad, nota: lineaPedido.nota,
    }).from(lineaPedido).innerJoin(material, eq(lineaPedido.materialId, material.id)).where(eq(lineaPedido.pedidoId, p.id)).orderBy(sql`linea_pedido.rowid`);
    const compras = await db.select({
      id: compra.id, lineaId: compra.lineaId, proveedor: proveedor.nombre, cantidad: compra.cantidad, precioUnitario: compra.precioUnitario, incluyeIgv: compra.incluyeIgv, fecha: compra.fecha,
    }).from(compra).innerJoin(proveedor, eq(compra.proveedorId, proveedor.id)).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id))
      .where(eq(lineaPedido.pedidoId, p.id)).orderBy(sql`compra.rowid`);
    const { recibidas } = await totales([p.id]);
    // Todas las recepciones (también las anuladas, marcadas) para poder anular una; solo viajan dentro de `compras`.
    const recepciones = compras.length === 0 ? [] : await db.select({ id: recepcion.id, compraId: recepcion.compraId, cantidad: recepcion.cantidad, fecha: recepcion.fecha, anuladaEn: recepcion.anuladaEn })
      .from(recepcion).where(inArray(recepcion.compraId, compras.map((k) => k.id))).orderBy(sql`recepcion.rowid`);

    const salida = lineas.map((l) => {
      const suyas = compras.filter((k) => k.lineaId === l.id);
      const comprado = suyas.reduce((s, k) => s + k.cantidad, 0);
      const recibido = suyas.reduce((s, k) => s + (recibidas.get(k.id) ?? 0), 0);
      const base = { ...l, estado: estadoLinea(l.cantidad, comprado, recibido), comprado, recibido };
      // Quien no ve precios no recibe ni la clave `compras`: ni proveedor, ni precio, ni monto.
      return verPrecios
        ? { ...base, compras: suyas.map((k) => ({ id: k.id, proveedor: k.proveedor, cantidad: k.cantidad, precioUnitario: k.precioUnitario, incluyeIgv: k.incluyeIgv, fecha: k.fecha, recibido: recibidas.get(k.id) ?? 0,
          recepciones: recepciones.filter((x) => x.compraId === k.id).map((x) => ({ id: x.id, cantidad: x.cantidad, fecha: x.fecha, anulada: x.anuladaEn !== null })) })) }
        : base;
    });
    return c.json({ ...p, motivo: p.proyectoId ? "proyecto" : "stock", estado: estadoPedido(salida.map((l) => l.estado)), lineas: salida });
  });

  r.post("/pedidos/lineas/:lineaId/compras", guardia("compra.registrar"), async (c) => {
    const datos = await leerCuerpo(c, NuevaCompra);
    const [linea] = await db.select({ id: lineaPedido.id, cantidad: lineaPedido.cantidad, nombre: material.nombre, unidadCompra: material.unidadCompra })
      .from(lineaPedido).innerJoin(material, eq(lineaPedido.materialId, material.id)).where(eq(lineaPedido.id, c.req.param("lineaId")));
    if (!linea) throw new ErrorDominio("Línea de pedido no encontrada", "no_encontrado");
    if (esUnidadEntera(linea.unidadCompra) && !Number.isInteger(datos.cantidad)) throw new ErrorDominio(mensajeEntera(linea.nombre, linea.unidadCompra));
    const [{ total }] = await db.select({ total: sql<number>`coalesce(sum(${compra.cantidad}), 0)` }).from(compra).where(eq(compra.lineaId, linea.id)) as [{ total: number }];
    validarCompra(linea.cantidad, Number(total), datos.cantidad);

    // La suma se vuelve a comprobar dentro de los propios INSERT: dos compras a la vez no pueden pasar de lo pedido. El proveedor nuevo y la compra
    // van en un solo lote, ambos con la misma condición: si la compra se rechaza, tampoco queda el proveedor.
    const cabe = sql`(select coalesce(sum(cantidad), 0) from compra where linea_id = ${linea.id}) + ${datos.cantidad} <= ${linea.cantidad} + 1e-9`;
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
    const insertarCompra = db.insert(compra).select(sql`select ${id}, ${linea.id}, ${proveedorId}, ${datos.cantidad}, ${datos.precioUnitario}, ${datos.incluyeIgv ? 1 : 0}, ${(datos.fecha ?? new Date()).getTime()}, ${c.get("usuario")!.id}, ${Date.now()}
      where ${cabe}`).returning({ id: compra.id });
    const resultados = await db.batch(crearProveedor ? [crearProveedor, insertarCompra] : [insertarCompra]);
    const creada = resultados[resultados.length - 1] as { id: string }[];
    if (creada.length === 0) throw new ErrorDominio("La línea cambió mientras registrabas. Recarga y revisa cuánto falta por comprar.", "conflicto");
    return c.json({ id }, 201);
  });

  /** Compra con su línea y material, y la fila de stock que le corresponde (color comparado sin mayúsculas ni tildes), si ya existe. */
  const contextoDeCompra = async (compraId: string) => {
    const [k] = await db.select({ cantidad: compra.cantidad, color: lineaPedido.color, materialId: material.id, nombre: material.nombre, unidadCompra: material.unidadCompra })
      .from(compra).innerJoin(lineaPedido, eq(compra.lineaId, lineaPedido.id)).innerJoin(material, eq(lineaPedido.materialId, material.id)).where(eq(compra.id, compraId));
    if (!k) throw new ErrorDominio("Compra no encontrada", "no_encontrado");
    const filas = await db.select().from(stock).where(eq(stock.materialId, k.materialId));
    return { ...k, fila: filas.find((s) => normalizarTexto(s.color ?? "") === normalizarTexto(k.color ?? "")) };
  };

  r.post("/compras/:compraId/recepciones", guardia("recepcion.registrar"), async (c) => {
    const datos = await leerCuerpo(c, NuevaRecepcion);
    const compraId = c.req.param("compraId");
    const k = await contextoDeCompra(compraId);
    if (esUnidadEntera(k.unidadCompra) && !Number.isInteger(datos.cantidad)) {
      throw new ErrorDominio(mensajeEntera(k.nombre, k.unidadCompra));
    }
    const [{ total }] = await db.select({ total: sql<number>`coalesce(sum(${recepcion.cantidad}), 0)` }).from(recepcion)
      .where(and(eq(recepcion.compraId, compraId), isNull(recepcion.anuladaEn))) as [{ total: number }];
    validarRecepcion(k.cantidad, Number(total), datos.cantidad);

    // Recepción y aumento de stock van en un solo lote. La suma se vuelve a comprobar dentro del INSERT (dos recepciones a la vez no pueden
    // pasar de lo comprado) y el stock solo sube si esa fila se insertó.
    const id = crypto.randomUUID();
    const cabe = sql`(select coalesce(sum(cantidad), 0) from recepcion where compra_id = ${compraId} and anulada_en is null) + ${datos.cantidad} <= ${k.cantidad} + ${TOLERANCIA}`;
    const insertada = sql`exists (select 1 from recepcion where id = ${id})`;
    const ahora = Date.now();
    const insertarRecepcion = db.insert(recepcion).select(sql`select ${id}, ${compraId}, ${datos.cantidad}, ${(datos.fecha ?? new Date()).getTime()}, ${c.get("usuario")!.id}, null, null, ${ahora}
      where ${cabe}`).returning({ id: recepcion.id });
    const color = k.color ?? "";
    const nuevaFilaId = crypto.randomUUID();
    const mismoColor = sql`lower(coalesce(color, '')) = lower(${color})`;
    const sumarStock = k.fila
      ? [db.update(stock).set({ cantidad: sql`${stock.cantidad} + ${datos.cantidad}` }).where(and(eq(stock.id, k.fila.id), insertada))]
      : [
        // Sin fila: se crea con la cantidad recibida, solo si la recepción se insertó y no apareció otra del mismo color mientras tanto.
        // Ambos lados de la comparación usan lower() de SQL, así que colores con tilde coinciden consigo mismos.
        db.insert(stock).select(sql`select ${nuevaFilaId}, ${k.materialId}, ${k.color ?? null}, ${datos.cantidad}, ${ahora}
          where ${insertada} and not exists (select 1 from stock where material_id = ${k.materialId} and ${mismoColor})`),
        // Si la fila ya existía (otra apareció en medio), se suma sobre ella; la recién creada se excluye para no sumar dos veces.
        db.update(stock).set({ cantidad: sql`${stock.cantidad} + ${datos.cantidad}` })
          .where(and(eq(stock.materialId, k.materialId), sql`lower(coalesce(${stock.color}, '')) = lower(${color})`, sql`${stock.id} <> ${nuevaFilaId}`, insertada)),
      ];
    const [creada] = await db.batch([insertarRecepcion, ...sumarStock]);
    if ((creada as { id: string }[]).length === 0) throw new ErrorDominio("La compra cambió mientras registrabas. Recarga y revisa cuánto falta por recibir.", "conflicto");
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
      db.update(stock).set({ cantidad: sql`max(0, ${stock.cantidad} - ${rec.cantidad})` }).where(and(eq(stock.id, fila.id), sql`changes() > 0`)),
    ]);
    if ((anulada as { id: string }[]).length === 0) throw new ErrorDominio("La recepción o el stock cambiaron mientras anulabas. Recarga y revisa.", "conflicto");
    return c.json({ id: rec.id, anulada: true });
  });

  r.get("/proveedores", requiereSesion, async (c) => {
    if (!puedeVerPrecios(c.get("usuario")!.rol)) throw new ErrorDominio("No tienes permiso para ver proveedores", "prohibido");
    return c.json(await db.select().from(proveedor).orderBy(proveedor.nombreNormalizado));
  });

  return r;
}
