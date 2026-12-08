import { Hono } from "hono";
import { and, eq, inArray, max, sql } from "drizzle-orm";
import { z } from "zod";
import { accesorioModelo, archivo, material, modelo, pieza, versionModelo } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { normalizarTexto } from "../../domain/texto";
import { AREAS, CANTOS, CLAVES_COLOR } from "../../domain/tipos";
import { guardia, requiereSesion } from "../auth-middleware";
import { urlDeArchivo, urlsDeArchivos, verificarImagen } from "../imagenes";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const opc = <T extends z.ZodType>(t: T) => t.nullish();
const ModeloNuevo = z.object({
  codigo: z.string().trim().min(1),
  nombre: z.string().trim().min(1),
  nivel: opc(z.enum(["inicial", "primaria", "secundaria"])),
  categoria: z.string().trim().min(1),
});
const VersionNueva = z.object({
  fuente: z.enum(["manual", "propuesta_ia"]).default("manual"),
  normaRef: opc(z.string()),
  notas: opc(z.string()),
});
const mm = opc(z.number().int().positive());
const PiezaEntrada = z.object({
  nombre: z.string().trim().min(1),
  area: z.enum(AREAS),
  materialId: opc(z.string()),
  cantidadPorUnidad: z.number().int().positive().default(1),
  consumoPorUnidad: z.number().min(0).optional(),
  claveColor: opc(z.enum(CLAVES_COLOR)),
  largoMm: mm, anchoMm: mm, espesorMm: mm,
  respetarVeta: z.boolean().default(false),
  cantoL1: opc(z.enum(CANTOS)), cantoL2: opc(z.enum(CANTOS)), cantoA1: opc(z.enum(CANTOS)), cantoA2: opc(z.enum(CANTOS)),
  ranuras: z.unknown().optional(),
  notas: opc(z.string()),
});
const AccesorioEntrada = z.object({
  materialId: z.string().min(1),
  cantidadPorUnidad: z.number().positive(),
  area: z.enum(["melamina", "metal"]),
  claveColor: opc(z.enum(CLAVES_COLOR)),
});
const Despiece = z.object({ piezas: z.array(PiezaEntrada), accesorios: z.array(AccesorioEntrada).default([]) });

const noEncontrado = (que: string) => new ErrorDominio(`${que} no encontrado`, "no_encontrado");

export function rutasModelos({ db, almacen }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.get("/", requiereSesion, async (c) => {
    const { q, nivel, categoria } = c.req.query();
    const [modelos, versiones] = await Promise.all([db.select().from(modelo), db.select().from(versionModelo)]);
    const urls = await urlsDeArchivos(db, almacen, modelos.map((m) => m.imagenArchivoId));
    const buscado = q ? normalizarTexto(q) : null;
    return c.json(
      modelos
        .filter((m) => (!nivel || m.nivel === nivel) && (!categoria || m.categoria === categoria))
        .filter((m) => !buscado || normalizarTexto(`${m.nombre} ${m.codigo}`).includes(buscado))
        .map((m) => ({ ...m, imagenUrl: m.imagenArchivoId ? urls.get(m.imagenArchivoId) ?? null : null, versiones: versiones.filter((v) => v.modeloId === m.id).map(({ id, numero, estado }) => ({ id, numero, estado })) })),
    );
  });

  // «m-a1» y «M-A1 » son el mismo código: se compara sin mayúsculas ni espacios de los bordes.
  const verificarCodigoLibre = async (codigo: string) => {
    const [igual] = await db.select({ codigo: modelo.codigo }).from(modelo).where(sql`lower(trim(${modelo.codigo})) = ${codigo.trim().toLowerCase()}`);
    if (igual) throw new ErrorDominio(`Ya existe un modelo con el código ${igual.codigo}`, "conflicto");
  };

  r.post("/", guardia("biblioteca.editar"), async (c) => {
    const datos = await leerCuerpo(c, ModeloNuevo);
    await verificarCodigoLibre(datos.codigo);
    const [m] = await db.insert(modelo).values(datos).returning();
    return c.json(m, 201);
  });

  r.get("/:id", requiereSesion, async (c) => {
    const [m] = await db.select().from(modelo).where(eq(modelo.id, c.req.param("id")));
    if (!m) throw noEncontrado("Modelo");
    const urls = await urlsDeArchivos(db, almacen, [m.imagenArchivoId]);
    return c.json({ ...m, imagenUrl: m.imagenArchivoId ? urls.get(m.imagenArchivoId) ?? null : null, versiones: await db.select().from(versionModelo).where(eq(versionModelo.modeloId, m.id)) });
  });

  // Foto referencial del mueble (la sube Diseño). `null` la quita.
  r.put("/:id/imagen", guardia("biblioteca.editar"), async (c) => {
    const { archivoId } = await leerCuerpo(c, z.object({ archivoId: z.string().min(1).nullable() }));
    if (archivoId) await verificarImagen(db, archivoId);
    const [m] = await db.update(modelo).set({ imagenArchivoId: archivoId }).where(eq(modelo.id, c.req.param("id"))).returning();
    if (!m) throw noEncontrado("Modelo");
    return c.json({ id: m.id, imagenArchivoId: m.imagenArchivoId });
  });

  r.post("/:id/versiones", guardia("biblioteca.editar"), async (c) => {
    const modeloId = c.req.param("id");
    const [m] = await db.select().from(modelo).where(eq(modelo.id, modeloId));
    if (!m) throw noEncontrado("Modelo");
    const datos = await leerCuerpo(c, VersionNueva);
    const [{ ultimo }] = (await db.select({ ultimo: max(versionModelo.numero) }).from(versionModelo).where(eq(versionModelo.modeloId, modeloId))) as [{ ultimo: number | null }];
    const [v] = await db.insert(versionModelo).values({ modeloId, numero: (ultimo ?? 0) + 1, ...datos }).returning();
    return c.json(v, 201);
  });

  // Modelo nuevo a partir de otro (familias: misma estructura, otra medida). Copia el despiece
  // de la última versión validada (o, si no hay, de la más reciente) a una versión 1 en borrador.
  r.post("/:id/clonar", guardia("biblioteca.editar"), async (c) => {
    const [origen] = await db.select().from(modelo).where(eq(modelo.id, c.req.param("id")));
    if (!origen) throw noEncontrado("Modelo");
    const datos = await leerCuerpo(c, z.object({ codigo: z.string().trim().min(1), nombre: z.string().trim().min(1) }));
    await verificarCodigoLibre(datos.codigo);

    const versiones = await db.select().from(versionModelo).where(eq(versionModelo.modeloId, origen.id));
    const fuente = [...versiones].sort((a, b) => Number(b.estado === "validada") - Number(a.estado === "validada") || b.numero - a.numero)[0];

    // Todo en un solo lote: o queda el modelo completo (con su versión, piezas y accesorios) o no queda nada y se puede reintentar.
    const copiaId = crypto.randomUUID(), versionId = crypto.randomUUID();
    const [piezas, accesorios] = fuente
      ? await Promise.all([
        db.select().from(pieza).where(eq(pieza.versionModeloId, fuente.id)),
        db.select().from(accesorioModelo).where(eq(accesorioModelo.versionModeloId, fuente.id)),
      ])
      : [[], []];
    try {
      await db.batch([
        db.insert(modelo).values({ id: copiaId, ...datos, nivel: origen.nivel, categoria: origen.categoria, imagenArchivoId: origen.imagenArchivoId }),
        db.insert(versionModelo).values({ id: versionId, modeloId: copiaId, numero: 1, planoArchivoId: fuente?.planoArchivoId ?? null, notas: `Copia de ${origen.codigo}` }),
        ...(piezas.length ? [db.insert(pieza).values(piezas.map(({ id: _id, ...p }) => ({ ...p, versionModeloId: versionId })))] : []),
        ...(accesorios.length ? [db.insert(accesorioModelo).values(accesorios.map(({ id: _id, ...a }) => ({ ...a, versionModeloId: versionId })))] : []),
      ] as never);
    } catch (e) {
      // Otro clon con el mismo código ganó la carrera (el código es único en la base).
      if (/unique/i.test(String((e as Error).message) + String((e as { cause?: Error }).cause?.message))) throw new ErrorDominio(`Ya existe un modelo con el código ${datos.codigo}`, "conflicto");
      throw e;
    }
    const [copia] = await db.select().from(modelo).where(eq(modelo.id, copiaId));
    return c.json({ ...copia!, versionId }, 201);
  });

  return r;
}

export function rutasVersiones({ db, almacen }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();
  const cargar = async (id: string) => {
    const [v] = await db.select().from(versionModelo).where(eq(versionModelo.id, id));
    if (!v) throw noEncontrado("Versión");
    return v;
  };

  r.get("/:id", requiereSesion, async (c) => {
    const v = await cargar(c.req.param("id"));
    const [piezas, accesorios] = await Promise.all([
      db.select().from(pieza).where(eq(pieza.versionModeloId, v.id)),
      db.select().from(accesorioModelo).where(eq(accesorioModelo.versionModeloId, v.id)),
    ]);
    const [plano] = v.planoArchivoId ? await db.select().from(archivo).where(eq(archivo.id, v.planoArchivoId)) : [];
    return c.json({ ...v, piezas, accesorios, planoUrl: plano ? await urlDeArchivo(almacen, plano) : null, planoTipo: plano?.tipo ?? null });
  });

  // Plano o documento de la versión (PDF o imagen). Solo mientras es borrador; `null` lo quita.
  r.put("/:id/plano", guardia("biblioteca.editar"), async (c) => {
    const v = await cargar(c.req.param("id"));
    if (v.estado !== "borrador") throw new ErrorDominio("Solo se cambia el plano de una versión en borrador. Crea una versión nueva.", "conflicto");
    const { archivoId } = await leerCuerpo(c, z.object({ archivoId: z.string().min(1).nullable() }));
    if (archivoId) {
      const [a] = await db.select({ id: archivo.id }).from(archivo).where(eq(archivo.id, archivoId));
      if (!a) throw new ErrorDominio("El archivo no existe: súbelo primero");
    }
    // La condición va en el UPDATE: si entre la lectura y la escritura la versión se validó, el plano validado no se cambia.
    const [cambiado] = await db.update(versionModelo).set({ planoArchivoId: archivoId })
      .where(and(eq(versionModelo.id, v.id), eq(versionModelo.estado, "borrador"))).returning({ id: versionModelo.id });
    if (!cambiado) throw new ErrorDominio("La versión se validó mientras la editabas: el plano ya no se puede cambiar. Crea una versión nueva.", "conflicto");
    return c.json({ id: v.id, planoArchivoId: archivoId });
  });

  r.put("/:id/despiece", guardia("biblioteca.editar"), async (c) => {
    const v = await cargar(c.req.param("id"));
    if (v.estado !== "borrador") throw new ErrorDominio("Solo se edita el despiece de una versión en borrador. Crea una versión nueva.", "conflicto");
    const { piezas, accesorios } = await leerCuerpo(c, Despiece);

    const ids = [...new Set([...piezas.map((p) => p.materialId), ...accesorios.map((a) => a.materialId)].filter((x): x is string => !!x))];
    const existentes = ids.length ? await db.select({ id: material.id }).from(material).where(inArray(material.id, ids)) : [];
    const faltan = ids.filter((i) => !existentes.some((e) => e.id === i));
    if (faltan.length) throw new ErrorDominio(`Material no encontrado: ${faltan.join(", ")}`);

    const filas = piezas.map((p) => {
      if ((p.area === "melamina" || p.area === "metal") && !p.materialId) throw new ErrorDominio(`La pieza ${p.nombre} necesita un material`);
      if (p.area === "melamina" && (!p.largoMm || !p.anchoMm)) throw new ErrorDominio(`La pieza de melamina ${p.nombre} necesita largo y ancho`);
      const consumo = p.consumoPorUnidad
        ?? (p.area === "melamina" ? (p.cantidadPorUnidad * p.largoMm! * p.anchoMm!) / 1_000_000
          : p.area === "tercero" ? p.cantidadPorUnidad : undefined);
      // El metal puede quedar sin estimación: Planta ingresa a mano el requerimiento optimizado de tubos.
      if (consumo === undefined && p.area !== "metal") throw new ErrorDominio(`La pieza ${p.nombre} necesita consumoPorUnidad`);
      return { ...p, versionModeloId: v.id, consumoPorUnidad: consumo ?? null, ranuras: p.ranuras ?? null };
    });

    // El lote es atómico: si la versión se validó mientras tanto, la primera sentencia falla a propósito (abs del entero más
    // pequeño desborda en SQLite) y no se escribe nada. Así el despiece de una versión validada nunca se cambia.
    const sigueBorrador = sql`select case when exists (select 1 from version_modelo where id = ${v.id} and estado = 'borrador') then 1 else abs(-9223372036854775807 - 1) end`;
    try {
      await db.batch([
        db.run(sigueBorrador),
        db.delete(pieza).where(eq(pieza.versionModeloId, v.id)),
        db.delete(accesorioModelo).where(eq(accesorioModelo.versionModeloId, v.id)),
        ...(filas.length ? [db.insert(pieza).values(filas)] : []),
        ...(accesorios.length ? [db.insert(accesorioModelo).values(accesorios.map((a) => ({ ...a, versionModeloId: v.id })))] : []),
      ] as never);
    } catch (e) {
      const [ahora] = await db.select({ estado: versionModelo.estado }).from(versionModelo).where(eq(versionModelo.id, v.id));
      if (ahora && ahora.estado !== "borrador") throw new ErrorDominio("La versión se validó mientras la editabas: el despiece ya no se puede cambiar. Crea una versión nueva.", "conflicto");
      throw e;
    }
    return c.json({ piezas: filas.length, accesorios: accesorios.length });
  });

  r.post("/:id/validar", guardia("biblioteca.editar"), async (c) => {
    const v = await cargar(c.req.param("id"));
    if (v.estado !== "borrador") throw new ErrorDominio("Solo se puede validar una versión en borrador", "conflicto");
    const [{ n }] = (await db.select({ n: sql<number>`count(*)` }).from(pieza).where(eq(pieza.versionModeloId, v.id))) as [{ n: number }];
    if (!n) throw new ErrorDominio("No se puede validar una versión sin piezas");
    // La condición va en el UPDATE: si otra validación se adelantó, no se aplica dos veces.
    const [validada] = await db.update(versionModelo)
      .set({ estado: "validada", validadaPor: c.get("usuario")!.id, validadaEn: new Date() })
      .where(and(eq(versionModelo.id, v.id), eq(versionModelo.estado, "borrador"))).returning();
    if (!validada) throw new ErrorDominio("La versión ya fue validada por otra persona", "conflicto");
    return c.json(validada);
  });

  r.post("/:id/obsoleta", guardia("biblioteca.editar"), async (c) => {
    const v = await cargar(c.req.param("id"));
    if (v.estado !== "validada") throw new ErrorDominio("Solo una versión validada puede quedar obsoleta", "conflicto");
    const [o] = await db.update(versionModelo).set({ estado: "obsoleta" })
      .where(and(eq(versionModelo.id, v.id), eq(versionModelo.estado, "validada"))).returning();
    if (!o) throw new ErrorDominio("La versión cambió de estado mientras la editabas", "conflicto");
    return c.json(o);
  });

  return r;
}
