import { getTableName, sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import type { BatchItem } from "drizzle-orm/batch";
import type { Db } from "./db/cliente";
import * as t from "./db/schema";

/** Lo que se borra, de lo que depende de otras cosas hacia lo que las demás necesitan (así las llaves foráneas no estorban). */
export const A_BORRAR: SQLiteTable[] = [
  t.pago, t.comprobanteCompra, t.comprobante, t.movimientoStock, t.recepcion, t.cotizacion, t.compra, t.lineaPedido, t.pedido, t.proveedor,
  t.despacho, t.avanceEstacion, t.avanceItem, t.optimizado, t.revision, t.cambioEstadoItem, t.itemProyecto, t.proyecto,
  t.accesorioModelo, t.pieza, t.versionModelo, t.modelo, t.stock, t.material, t.archivo,
];
/** Lo que se conserva: quién puede entrar (usuarios y sesiones) y los checklists de la norma. */
export const A_CONSERVAR: SQLiteTable[] = [t.usuario, t.session, t.account, t.verification, t.checklistNorma, t.puntoChecklist];

export const FRASE_CONFIRMACION = "BORRAR TODO";

export async function contar(db: Db, tablas: SQLiteTable[]): Promise<{ tabla: string; filas: number }[]> {
  const salida: { tabla: string; filas: number }[] = [];
  for (const tabla of tablas) {
    const [r] = await db.select({ n: sql<number>`count(*)` }).from(tabla) as [{ n: number }];
    salida.push({ tabla: getTableName(tabla), filas: Number(r.n) });
  }
  return salida;
}

/** Todo lo que se va a borrar, tabla por tabla, para guardarlo antes en un archivo. */
export async function copiaDeLoQueSeBorra(db: Db): Promise<Record<string, unknown[]>> {
  const copia: Record<string, unknown[]> = {};
  for (const tabla of A_BORRAR) copia[getTableName(tabla)] = await db.select().from(tabla);
  return copia;
}

/** Borra todo lo de `A_BORRAR` en un solo lote: o se borra todo o no se borra nada. */
export async function borrarTodo(db: Db): Promise<void> {
  const ops: BatchItem<"sqlite">[] = A_BORRAR.map((tabla) => db.delete(tabla));
  await db.batch(ops as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
}
