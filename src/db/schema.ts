import { sqliteTable, text, integer, real, uniqueIndex, index, check, primaryKey } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { ESTADOS_AVANCE } from "../domain/avance";
import { ROLES, ESTADOS_ITEM, AREAS, CANTOS, CLAVES_COLOR } from "../domain/tipos";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const fecha = (nombre: string) => integer(nombre, { mode: "timestamp_ms" });
const creadoEn = () => fecha("creado_en").notNull().$defaultFn(() => new Date());

export const usuario = sqliteTable("usuario", {
  id: id(),
  nombre: text("nombre").notNull(),
  correo: text("correo").notNull().unique(),
  correoVerificado: integer("correo_verificado", { mode: "boolean" }).notNull().default(false),
  image: text("image"), // lo exige Better Auth; no se usa
  rol: text("rol", { enum: ROLES }).notNull(),
  creadoEn: creadoEn(),
  actualizadoEn: fecha("actualizado_en").notNull().$defaultFn(() => new Date()),
});

export const material = sqliteTable("material", {
  id: id(),
  nombre: text("nombre").notNull(),
  tipo: text("tipo", { enum: ["tablero", "tubo", "accesorio", "pintura", "herramienta", "insumo", "embalaje", "electrico", "otro"] }).notNull(),
  /** Dónde está guardado en el almacén (opcional). */
  ubicacion: text("ubicacion"),
  espesorMm: integer("espesor_mm"),
  unidadCompra: text("unidad_compra").notNull(),
  unidadConsumo: text("unidad_consumo").notNull(),
  factorConversion: real("factor_conversion").notNull(),
  merma: real("merma").notNull().default(0),
  planchaLargoMm: integer("plancha_largo_mm"),
  planchaAnchoMm: integer("plancha_ancho_mm"),
  /** Foto del material o accesorio (la sube Almacén). */
  imagenArchivoId: text("imagen_archivo_id").references(() => archivo.id),
}, (t) => [
  check("material_factor_positivo", sql`${t.factorConversion} > 0`),
  check("material_merma_rango", sql`${t.merma} >= 0 AND ${t.merma} <= 1`),
]);

// Único (materialId, color) con color null tratado como "sin color": ver la migración de índices únicos.
export const stock = sqliteTable("stock", {
  id: id(),
  materialId: text("material_id").notNull().references(() => material.id),
  color: text("color"),
  cantidad: real("cantidad").notNull(),
  /** Fecha del último conteo o ajuste confirmado por Almacén (recibir o anular una compra no la mueve). */
  actualizadoEn: fecha("actualizado_en").notNull().$defaultFn(() => new Date()),
  /** Sube en 1 con cada cambio del saldo, también al recibir. Sirve para avisar si alguien cambió el saldo mientras otra persona lo editaba. */
  revision: integer("revision").notNull().default(0),
});

export const modelo = sqliteTable("modelo", {
  id: id(),
  codigo: text("codigo").notNull().unique(),
  nombre: text("nombre").notNull(),
  nivel: text("nivel", { enum: ["inicial", "primaria", "secundaria"] }),
  categoria: text("categoria").notNull(),
  /** Foto referencial del mueble (la sube Diseño). */
  imagenArchivoId: text("imagen_archivo_id").references(() => archivo.id),
});

export const archivo = sqliteTable("archivo", {
  id: id(),
  tipo: text("tipo").notNull(),
  clave: text("clave").notNull(),
  nombreOriginal: text("nombre_original").notNull(),
  tamanoBytes: integer("tamano_bytes").notNull(),
  /** Dirección de lectura cuando el almacén la entrega al terminar la subida (Vercel Blob). Vacía en el almacén local. */
  url: text("url"),
  subidoPor: text("subido_por").references(() => usuario.id),
  creadoEn: creadoEn(),
});

export const versionModelo = sqliteTable("version_modelo", {
  id: id(),
  modeloId: text("modelo_id").notNull().references(() => modelo.id),
  numero: integer("numero").notNull(),
  estado: text("estado", { enum: ["borrador", "validada", "obsoleta"] }).notNull().default("borrador"),
  fuente: text("fuente", { enum: ["manual", "propuesta_ia"] }).notNull().default("manual"),
  normaRef: text("norma_ref"),
  planoArchivoId: text("plano_archivo_id").references(() => archivo.id),
  validadaPor: text("validada_por").references(() => usuario.id),
  validadaEn: fecha("validada_en"),
  notas: text("notas"),
}, (t) => [uniqueIndex("version_modelo_numero").on(t.modeloId, t.numero)]);

export const pieza = sqliteTable("pieza", {
  id: id(),
  versionModeloId: text("version_modelo_id").notNull().references(() => versionModelo.id),
  nombre: text("nombre").notNull(),
  area: text("area", { enum: AREAS }).notNull(),
  materialId: text("material_id").references(() => material.id),
  cantidadPorUnidad: integer("cantidad_por_unidad").notNull().default(1),
  /** Vacío en piezas de metal cuando Planta registra el optimizado de tubos a mano. */
  consumoPorUnidad: real("consumo_por_unidad"),
  claveColor: text("clave_color", { enum: CLAVES_COLOR }),
  largoMm: integer("largo_mm"),
  anchoMm: integer("ancho_mm"),
  espesorMm: integer("espesor_mm"),
  respetarVeta: integer("respetar_veta", { mode: "boolean" }).notNull().default(false),
  cantoL1: text("canto_l1", { enum: CANTOS }),
  cantoL2: text("canto_l2", { enum: CANTOS }),
  cantoA1: text("canto_a1", { enum: CANTOS }),
  cantoA2: text("canto_a2", { enum: CANTOS }),
  ranuras: text("ranuras", { mode: "json" }),
  notas: text("notas"),
}, (t) => [index("pieza_version").on(t.versionModeloId)]);

export const accesorioModelo = sqliteTable("accesorio_modelo", {
  id: id(),
  versionModeloId: text("version_modelo_id").notNull().references(() => versionModelo.id),
  materialId: text("material_id").notNull().references(() => material.id),
  cantidadPorUnidad: real("cantidad_por_unidad").notNull(),
  area: text("area", { enum: ["melamina", "metal"] }).notNull(),
  claveColor: text("clave_color", { enum: CLAVES_COLOR }),
}, (t) => [index("accesorio_modelo_version").on(t.versionModeloId)]);

export const proyecto = sqliteTable("proyecto", {
  id: id(),
  nombre: text("nombre").notNull(),
  cliente: text("cliente").notNull(),
  codigoOp: text("codigo_op"),
  fechaInicio: fecha("fecha_inicio"),
  fechaDespacho: fecha("fecha_despacho"),
  normaAplicable: text("norma_aplicable", { enum: ["minedu_ebr", "expediente"] }).notNull(),
  estado: text("estado").notNull().default("activo"),
  creadoEn: creadoEn(),
});

export const itemProyecto = sqliteTable("item_proyecto", {
  id: id(),
  proyectoId: text("proyecto_id").notNull().references(() => proyecto.id),
  descripcion: text("descripcion").notNull(),
  cantidad: integer("cantidad").notNull(),
  /** Código del mueble tal como viene en la ficha o plano (S-B1): enlaza el ítem con su modelo de la biblioteca. */
  codigo: text("codigo"),
  /** Material principal (polipropileno), tipo de tubo (redondo Ø 1"x1.2 mm) y medida (40x40, h=86 cm): salen de la ficha y se pueden corregir. */
  material: text("material"),
  tubo: text("tubo"),
  medida: text("medida"),
  versionModeloId: text("version_modelo_id").references(() => versionModelo.id),
  versionCongeladaId: text("version_congelada_id").references(() => versionModelo.id),
  estado: text("estado", { enum: ESTADOS_ITEM }).notNull().default("por_revisar"),
  revision: integer("revision").notNull().default(1),
  colores: text("colores", { mode: "json" }).notNull().$type<Record<string, string>>().default(sql`'{}'`),
  archivoFuenteId: text("archivo_fuente_id").references(() => archivo.id),
  paginaFuente: integer("pagina_fuente"),
  /** Imagen del mueble sacada de la OP o de su ficha (miniatura). El modelo de la biblioteca manda si ya tiene foto. */
  imagenArchivoId: text("imagen_archivo_id").references(() => archivo.id),
  /** Imagen de la ficha técnica de este ítem (la página de la OP que le corresponde). */
  fichaArchivoId: text("ficha_archivo_id").references(() => archivo.id),
}, (t) => [check("item_cantidad_positiva", sql`${t.cantidad} > 0`), index("item_proyecto_proyecto").on(t.proyectoId)]);

export const cambioEstadoItem = sqliteTable("cambio_estado_item", {
  id: id(),
  itemId: text("item_id").notNull().references(() => itemProyecto.id),
  desde: text("desde", { enum: ESTADOS_ITEM }).notNull(),
  hacia: text("hacia", { enum: ESTADOS_ITEM }).notNull(),
  usuarioId: text("usuario_id").notNull().references(() => usuario.id),
  motivo: text("motivo"),
  creadoEn: creadoEn(),
}, (t) => [index("cambio_estado_item_item").on(t.itemId)]);

export const checklistNorma = sqliteTable("checklist_norma", {
  id: id(),
  norma: text("norma", { enum: ["minedu_ebr", "expediente"] }).notNull(),
  version: integer("version").notNull(),
  vigente: integer("vigente", { mode: "boolean" }).notNull().default(false),
}, (t) => [uniqueIndex("checklist_norma_version").on(t.norma, t.version)]);

export const puntoChecklist = sqliteTable("punto_checklist", {
  id: id(),
  checklistId: text("checklist_id").notNull().references(() => checklistNorma.id),
  clave: text("clave").notNull(),
  texto: text("texto").notNull(),
  orden: integer("orden").notNull(),
}, (t) => [uniqueIndex("punto_checklist_clave").on(t.checklistId, t.clave)]);

export const revision = sqliteTable("revision", {
  id: id(),
  itemId: text("item_id").notNull().references(() => itemProyecto.id),
  numeroRevision: integer("numero_revision").notNull(),
  usuarioId: text("usuario_id").notNull().references(() => usuario.id),
  resultado: text("resultado", { enum: ["conforme", "observado"] }).notNull(),
  observaciones: text("observaciones").notNull().default(""),
  puntosMarcados: text("puntos_marcados", { mode: "json" }).notNull().$type<string[]>().default(sql`'[]'`),
  /** Versión del checklist de la norma con la que se hizo la revisión; null en las revisiones anteriores a este dato. */
  checklistVersion: integer("checklist_version"),
  creadoEn: creadoEn(),
}, (t) => [index("revision_item").on(t.itemId)]);

// Único (proyectoId, materialId, color) con color null tratado como "sin color": ver la migración de índices únicos.
export const optimizado = sqliteTable("optimizado", {
  id: id(),
  proyectoId: text("proyecto_id").notNull().references(() => proyecto.id),
  materialId: text("material_id").notNull().references(() => material.id),
  color: text("color"),
  cantidad: real("cantidad").notNull(),
  archivoId: text("archivo_id").references(() => archivo.id),
  registradoPor: text("registrado_por").notNull().references(() => usuario.id),
  registradoEn: fecha("registrado_en").notNull().$defaultFn(() => new Date()),
});

// Tablas que Better Auth necesita (nombres técnicos de la librería). El usuario es `usuario`.
export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: fecha("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: fecha("created_at").notNull(),
  updatedAt: fecha("updated_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => usuario.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => usuario.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: fecha("access_token_expires_at"),
  refreshTokenExpiresAt: fecha("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: fecha("created_at").notNull(),
  updatedAt: fecha("updated_at").notNull(),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: fecha("expires_at").notNull(),
  createdAt: fecha("created_at"),
  updatedAt: fecha("updated_at"),
});

/** Avance de fabricación por ítem y área (melamina, metal, terceros). Sin fila = pendiente. */
export const avanceItem = sqliteTable("avance_item", {
  id: id(),
  itemId: text("item_id").notNull().references(() => itemProyecto.id),
  area: text("area", { enum: AREAS }).notNull(),
  /** Se deriva de las unidades terminadas; se guarda para poder leerlo directo. */
  estado: text("estado", { enum: ESTADOS_AVANCE }).notNull().default("pendiente"),
  /** Unidades del ítem que ya se terminaron en esta área (de las `cantidad` que pide el ítem). */
  terminadas: integer("terminadas").notNull().default(0),
  /** Horas que Planta estima para esta área del ítem completo; vacío = sin estimar. */
  horasEstimadas: real("horas_estimadas"),
  actualizadoPor: text("actualizado_por").references(() => usuario.id),
  actualizadoEn: fecha("actualizado_en").notNull().$defaultFn(() => new Date()),
}, (t) => [
  uniqueIndex("avance_item_area").on(t.itemId, t.area),
  check("avance_horas_no_negativas", sql`${t.horasEstimadas} IS NULL OR ${t.horasEstimadas} >= 0`),
  check("avance_terminadas_no_negativas", sql`${t.terminadas} >= 0`),
]);

/** Unidades terminadas de un ítem en cada estación del taller (corte, canteado, soldadura…). Sin fila = 0. */
export const avanceEstacion = sqliteTable("avance_estacion", {
  id: id(),
  itemId: text("item_id").notNull().references(() => itemProyecto.id),
  area: text("area", { enum: AREAS }).notNull(),
  estacion: text("estacion").notNull(),
  terminadas: integer("terminadas").notNull().default(0),
  actualizadoPor: text("actualizado_por").references(() => usuario.id),
  actualizadoEn: fecha("actualizado_en").notNull().$defaultFn(() => new Date()),
}, (t) => [
  uniqueIndex("avance_estacion_unica").on(t.itemId, t.area, t.estacion),
  check("avance_estacion_no_negativas", sql`${t.terminadas} >= 0`),
]);

/** Unidades de un ítem que salieron hacia el cliente (una fila por salida). Una salida equivocada se anula, no se borra. */
export const despacho = sqliteTable("despacho", {
  id: id(),
  itemId: text("item_id").notNull().references(() => itemProyecto.id),
  cantidad: integer("cantidad").notNull(),
  /** Número de la guía de remisión u otro documento de salida (opcional). */
  documento: text("documento"),
  nota: text("nota"),
  fecha: fecha("fecha").notNull().$defaultFn(() => new Date()),
  registradoPor: text("registrado_por").notNull().references(() => usuario.id),
  anuladoEn: fecha("anulado_en"),
  anuladoPor: text("anulado_por").references(() => usuario.id),
  creadoEn: creadoEn(),
}, (t) => [check("despacho_cantidad_positiva", sql`${t.cantidad} > 0`), index("despacho_item").on(t.itemId)]);

/** Proveedores de Compras. El nombre es único sin distinguir mayúsculas ni tildes (nombreNormalizado = normalizarTexto(nombre)). */
export const proveedor = sqliteTable("proveedor", {
  id: id(),
  nombre: text("nombre").notNull(),
  nombreNormalizado: text("nombre_normalizado").notNull(),
  contacto: text("contacto"),
  telefono: text("telefono"),
  enlace: text("enlace"),
  nota: text("nota"),
  creadoEn: creadoEn(),
}, (t) => [uniqueIndex("proveedor_nombre_unico").on(t.nombreNormalizado)]);

/** Pedido de materiales hecho por Almacén o Planta; Compras lo atiende. */
export const pedido = sqliteTable("pedido", {
  id: id(),
  solicitadoPor: text("solicitado_por").notNull().references(() => usuario.id),
  rolSolicitante: text("rol_solicitante", { enum: ROLES }).notNull(),
  proyectoId: text("proyecto_id").references(() => proyecto.id),
  itemId: text("item_id").references(() => itemProyecto.id),
  nota: text("nota"),
  /** Un pedido equivocado se cancela, no se borra: deja de contar en estados y pendientes. */
  anuladoEn: fecha("anulado_en"),
  anuladoPor: text("anulado_por").references(() => usuario.id),
  creadoEn: creadoEn(),
}, (t) => [index("pedido_proyecto").on(t.proyectoId)]);

/** Una línea de pedido, en unidad de compra del material. */
export const lineaPedido = sqliteTable("linea_pedido", {
  id: id(),
  pedidoId: text("pedido_id").notNull().references(() => pedido.id),
  materialId: text("material_id").notNull().references(() => material.id),
  color: text("color"),
  cantidad: real("cantidad").notNull(),
  nota: text("nota"),
  anuladoEn: fecha("anulado_en"),
  anuladoPor: text("anulado_por").references(() => usuario.id),
}, (t) => [check("linea_pedido_cantidad_positiva", sql`${t.cantidad} > 0`), index("linea_pedido_pedido").on(t.pedidoId), index("linea_pedido_material").on(t.materialId)]);

/** Compra de (parte de) una línea a un proveedor. Precio en soles tal como lo da el proveedor. */
export const compra = sqliteTable("compra", {
  id: id(),
  lineaId: text("linea_id").notNull().references(() => lineaPedido.id),
  proveedorId: text("proveedor_id").notNull().references(() => proveedor.id),
  cantidad: real("cantidad").notNull(),
  precioUnitario: real("precio_unitario").notNull(),
  incluyeIgv: integer("incluye_igv", { mode: "boolean" }).notNull(),
  fecha: fecha("fecha").notNull().$defaultFn(() => new Date()),
  registradoPor: text("registrado_por").notNull().references(() => usuario.id),
  anuladaEn: fecha("anulada_en"),
  anuladaPor: text("anulada_por").references(() => usuario.id),
  creadoEn: creadoEn(),
}, (t) => [
  check("compra_cantidad_positiva", sql`${t.cantidad} > 0`),
  check("compra_precio_no_negativo", sql`${t.precioUnitario} >= 0`),
  index("compra_linea").on(t.lineaId),
  index("compra_proveedor").on(t.proveedorId),
]);

/** Cotización de una línea de pedido: sirve para comparar proveedores sin comprar. Se anula, no se borra. */
export const cotizacion = sqliteTable("cotizacion", {
  id: id(),
  lineaId: text("linea_id").notNull().references(() => lineaPedido.id),
  proveedorId: text("proveedor_id").notNull().references(() => proveedor.id),
  precioUnitario: real("precio_unitario").notNull(),
  incluyeIgv: integer("incluye_igv", { mode: "boolean" }).notNull(),
  /** Cuánto tiene el proveedor disponible (null si no lo dijo). */
  cantidadDisponible: real("cantidad_disponible"),
  plazoDias: integer("plazo_dias"),
  /** Contacto, enlace o dónde se consiguió. */
  referencia: text("referencia"),
  fecha: fecha("fecha").notNull().$defaultFn(() => new Date()),
  registradoPor: text("registrado_por").notNull().references(() => usuario.id),
  anuladaEn: fecha("anulada_en"),
  anuladaPor: text("anulada_por").references(() => usuario.id),
  creadoEn: creadoEn(),
}, (t) => [
  check("cotizacion_precio_no_negativo", sql`${t.precioUnitario} >= 0`),
  check("cotizacion_disponible_positiva", sql`${t.cantidadDisponible} is null or ${t.cantidadDisponible} > 0`),
  index("cotizacion_linea").on(t.lineaId),
]);

/** Lo que Almacén recibió de una compra. Una recepción equivocada se anula, no se borra. */
export const recepcion = sqliteTable("recepcion", {
  id: id(),
  compraId: text("compra_id").notNull().references(() => compra.id),
  cantidad: real("cantidad").notNull(),
  fecha: fecha("fecha").notNull().$defaultFn(() => new Date()),
  registradoPor: text("registrado_por").notNull().references(() => usuario.id),
  anuladaEn: fecha("anulada_en"),
  anuladaPor: text("anulada_por").references(() => usuario.id),
  creadoEn: creadoEn(),
  /** Clave que envía la pantalla en cada intento: repetir el mismo envío no crea otra recepción. Nula = envío sin clave (como antes). */
  clave: text("clave"),
}, (t) => [
  check("recepcion_cantidad_positiva", sql`${t.cantidad} > 0`),
  uniqueIndex("recepcion_compra_clave").on(t.compraId, t.clave).where(sql`${t.clave} is not null`),
  index("recepcion_compra").on(t.compraId),
]);

export const TIPOS_MOVIMIENTO_STOCK = ["recepcion", "anulacion_recepcion", "ajuste_manual", "carga_csv", "carga_excel"] as const;
/** Historial del saldo de cada material y color. Solo se agrega: no hay rutas que lo editen ni lo borren. `saldoAntes` nulo = no había dato previo. */
export const movimientoStock = sqliteTable("movimiento_stock", {
  id: id(),
  materialId: text("material_id").notNull().references(() => material.id),
  color: text("color"),
  tipo: text("tipo", { enum: TIPOS_MOVIMIENTO_STOCK }).notNull(),
  saldoAntes: real("saldo_antes"),
  saldoDespues: real("saldo_despues").notNull(),
  usuarioId: text("usuario_id").notNull().references(() => usuario.id),
  recepcionId: text("recepcion_id").references(() => recepcion.id),
  compraId: text("compra_id").references(() => compra.id),
  creadoEn: creadoEn(),
}, (t) => [index("movimiento_stock_material").on(t.materialId, t.creadoEn)]);

/** Factura o boleta de venta de un proveedor. Cubre una o varias compras. Se anula, no se borra. */
export const comprobante = sqliteTable("comprobante", {
  id: id(),
  tipo: text("tipo", { enum: ["factura", "boleta"] }).notNull(),
  numero: text("numero").notNull(),
  numeroNormalizado: text("numero_normalizado").notNull(),
  proveedorId: text("proveedor_id").notNull().references(() => proveedor.id),
  /** Monto del comprobante, con IGV, en soles. */
  monto: real("monto").notNull(),
  fecha: fecha("fecha").notNull().$defaultFn(() => new Date()),
  archivoId: text("archivo_id").references(() => archivo.id),
  estado: text("estado", { enum: ["pendiente", "controlado", "en_revision"] }).notNull().default("pendiente"),
  subidoPor: text("subido_por").notNull().references(() => usuario.id),
  controladoPor: text("controlado_por").references(() => usuario.id),
  controladoEn: fecha("controlado_en"),
  anuladoEn: fecha("anulado_en"),
  anuladoPor: text("anulado_por").references(() => usuario.id),
  creadoEn: creadoEn(),
}, (t) => [check("comprobante_monto_positivo", sql`${t.monto} > 0`)]);

/** Qué compras cubre cada comprobante. */
export const comprobanteCompra = sqliteTable("comprobante_compra", {
  comprobanteId: text("comprobante_id").notNull().references(() => comprobante.id),
  compraId: text("compra_id").notNull().references(() => compra.id),
}, (t) => [primaryKey({ columns: [t.comprobanteId, t.compraId] }), index("comprobante_compra_compra").on(t.compraId)]);

/** Pago registrado por Compras contra una compra (no se emite ningún pago). Se anula, no se borra. */
export const pago = sqliteTable("pago", {
  id: id(),
  compraId: text("compra_id").notNull().references(() => compra.id),
  monto: real("monto").notNull(),
  fecha: fecha("fecha").notNull().$defaultFn(() => new Date()),
  medio: text("medio", { enum: ["transferencia", "efectivo", "tarjeta", "otro"] }).notNull(),
  nota: text("nota"),
  registradoPor: text("registrado_por").notNull().references(() => usuario.id),
  anuladoEn: fecha("anulado_en"),
  anuladoPor: text("anulado_por").references(() => usuario.id),
  creadoEn: creadoEn(),
}, (t) => [check("pago_monto_positivo", sql`${t.monto} > 0`), index("pago_compra").on(t.compraId)]);
