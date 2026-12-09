import { Hono } from "hono";
import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../../db/cliente";
import { checklistNorma, itemProyecto, proyecto, puntoChecklist, revision } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { guardia, requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const NORMAS = ["minedu_ebr", "expediente"] as const;
type Norma = (typeof NORMAS)[number];

const Lista = z.object({
  puntos: z.array(z.object({ clave: z.string().trim().min(1).optional(), texto: z.string().trim().min(1) })).min(1),
});

const normaDe = (valor: string): Norma => {
  if (!(NORMAS as readonly string[]).includes(valor)) throw new ErrorDominio("Norma no encontrada", "no_encontrado");
  return valor as Norma;
};

async function vigente(db: Db, norma: Norma) {
  const [lista] = await db.select().from(checklistNorma).where(and(eq(checklistNorma.norma, norma), eq(checklistNorma.vigente, true)));
  if (!lista) return { norma, version: null, puntos: [] as { clave: string; texto: string; orden: number }[] };
  const puntos = await db.select({ clave: puntoChecklist.clave, texto: puntoChecklist.texto, orden: puntoChecklist.orden })
    .from(puntoChecklist).where(eq(puntoChecklist.checklistId, lista.id));
  return { norma, version: lista.version, puntos: puntos.sort((a, b) => a.orden - b.orden) };
}

export function rutasChecklists({ db }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.get("/:norma", requiereSesion, async (c) => c.json(await vigente(db, normaDe(c.req.param("norma")))));

  r.put("/:norma", guardia("checklist.editar"), async (c) => {
    const norma = normaDe(c.req.param("norma"));
    const { puntos } = await leerCuerpo(c, Lista);
    const claves = puntos.map((p) => p.clave ?? `p_${crypto.randomUUID().slice(0, 8)}`);
    if (new Set(claves).size !== claves.length) throw new ErrorDominio("Hay claves repetidas en el checklist");

    const [{ ultima }] = (await db.select({ ultima: max(checklistNorma.version) }).from(checklistNorma).where(eq(checklistNorma.norma, norma))) as [{ ultima: number | null }];
    const id = crypto.randomUUID();
    await db.batch([
      db.update(checklistNorma).set({ vigente: false }).where(eq(checklistNorma.norma, norma)),
      db.insert(checklistNorma).values({ id, norma, version: (ultima ?? 0) + 1, vigente: true }),
      db.insert(puntoChecklist).values(puntos.map((p, i) => ({ checklistId: id, clave: claves[i]!, texto: p.texto, orden: i }))),
    ]);
    return c.json(await vigente(db, norma));
  });

  return r;
}

export interface DatosRevision {
  itemId: string;
  usuarioId: string;
  resultado: "conforme" | "observado";
  observaciones: string;
  puntosMarcados: string[];
}

/**
 * Valida la revisión y devuelve el INSERT sin ejecutarlo, para meterlo en un lote junto con el
 * cambio de estado. Va dentro de un objeto porque las consultas de Drizzle son "thenables": si una
 * función async las devolviera sueltas, se ejecutarían al instante.
 * Las claves marcadas deben existir en el checklist vigente de la norma del proyecto.
 */
export async function prepararRevision(db: Db, a: DatosRevision) {
  const [fila] = await db.select({ revision: itemProyecto.revision, norma: proyecto.normaAplicable })
    .from(itemProyecto).innerJoin(proyecto, eq(proyecto.id, itemProyecto.proyectoId)).where(eq(itemProyecto.id, a.itemId));
  if (!fila) throw new ErrorDominio("Ítem no encontrado", "no_encontrado");

  const { puntos, version } = await vigente(db, fila.norma);
  const validas = new Set(puntos.map((p) => p.clave));
  const desconocidas = a.puntosMarcados.filter((k) => !validas.has(k));
  if (desconocidas.length > 0) throw new ErrorDominio(`Puntos que no están en el checklist de la norma del proyecto: ${desconocidas.join(", ")}`);

  const valores = {
    itemId: a.itemId, numeroRevision: fila.revision, usuarioId: a.usuarioId,
    resultado: a.resultado, observaciones: a.observaciones, puntosMarcados: a.puntosMarcados, checklistVersion: version,
  };
  return { valores, sentencia: db.insert(revision).values(valores) };
}

/** Guarda la revisión de un ítem. */
export async function registrarRevision(db: Db, a: DatosRevision): Promise<void> {
  await (await prepararRevision(db, a)).sentencia;
}
