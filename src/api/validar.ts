import type { Context } from "hono";
import type { ZodType } from "zod";
import { mensajeZod } from "../domain/csv-materiales";
import { ErrorDominio } from "../domain/errores";

/** Lee el cuerpo JSON y lo valida; si falla, lanza ErrorDominio (la app lo traduce a 400). */
export async function leerCuerpo<T>(c: Context, esquema: ZodType<T>): Promise<T> {
  const crudo = await c.req.json().catch(() => { throw new ErrorDominio("El cuerpo debe ser JSON válido"); });
  const r = esquema.safeParse(crudo);
  if (!r.success) throw new ErrorDominio(mensajeZod(r.error));
  return r.data;
}
