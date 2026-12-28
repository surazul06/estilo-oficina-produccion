import { and, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { Db } from "../db/cliente";
import { movimientoStock, stock } from "../db/schema";

type Tipo = "ajuste_manual" | "carga_csv" | "carga_excel" | "conteo";
type FilaStock = typeof stock.$inferSelect;

/**
 * Cambia el saldo de un material y deja su movimiento, en el mismo lote.
 * Si la fila de stock ya existe, solo se actualiza mientras nadie la haya tocado desde que se leyó (misma `revision`);
 * si alguien llegó antes, no se guarda ni el saldo ni el movimiento, y el resultado de la primera operación viene vacío.
 * `indiceStock` es la posición, dentro de `operaciones`, de la que guarda el saldo (para saber después si se aplicó).
 */
export function cambioDeSaldo(db: Db, c: { materialId: string; color: string | null; cantidad: number; previo?: FilaStock; tipo: Tipo; usuarioId: string; ahora: Date }): BatchItem<"sqlite">[] {
  const { materialId, color, cantidad, previo, tipo, usuarioId, ahora } = c;
  const guardar = previo
    ? db.update(stock).set({ color, cantidad, actualizadoEn: ahora, revision: sql`${stock.revision} + 1` })
      .where(and(eq(stock.id, previo.id), eq(stock.revision, previo.revision))).returning({ id: stock.id })
    : db.insert(stock).values({ materialId, color, cantidad, actualizadoEn: ahora }).returning({ id: stock.id });
  if (previo && previo.cantidad === cantidad) return [guardar]; // sin diferencia no hay movimiento que contar
  const movimiento = db.insert(movimientoStock).select(sql`select ${crypto.randomUUID()}, ${materialId}, ${color}, ${tipo}, ${previo ? previo.cantidad : null}, ${cantidad}, ${usuarioId}, null, null, ${ahora.getTime()} where changes() > 0`);
  return [guardar, movimiento];
}

/** Junta las operaciones de una carga en un solo lote y, al aplicarlo, cuenta los saldos que no se guardaron porque alguien los cambió antes. */
export function loteDeCarga(db: Db) {
  const operaciones: BatchItem<"sqlite">[] = [];
  const posiciones: number[] = [];
  return {
    agregar: (op: BatchItem<"sqlite">) => { operaciones.push(op); },
    agregarSaldo: (ops: BatchItem<"sqlite">[]) => { posiciones.push(operaciones.length); operaciones.push(...ops); },
    async aplicar(): Promise<number> {
      if (operaciones.length === 0) return 0;
      const resultados = await db.batch(operaciones as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
      return posiciones.filter((i) => (resultados[i] as { id: string }[]).length === 0).length;
    },
  };
}
