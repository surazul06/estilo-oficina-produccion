import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { basename } from "node:path";
import { z } from "zod";
import { archivo } from "../../db/schema";
import { ErrorDominio } from "../../domain/errores";
import { EXTENSION_POR_TIPO, TAMANO_MAXIMO, TIPOS_PERMITIDOS } from "../archivos";
import { requiereSesion } from "../auth-middleware";
import type { Deps, VariablesApp } from "../tipos";
import { leerCuerpo } from "../validar";

const Subida = z.object({
  nombre: z.string().trim().min(1),
  tipo: z.string(),
  tamanoBytes: z.number().int().positive(),
});

export function rutasArchivos({ db, almacen }: Deps) {
  const r = new Hono<{ Variables: VariablesApp }>();

  r.post("/subida", requiereSesion, async (c) => {
    const { nombre, tipo, tamanoBytes } = await leerCuerpo(c, Subida);
    if (!TIPOS_PERMITIDOS.includes(tipo)) return c.json({ error: `Tipo de archivo no permitido. Usa ${TIPOS_PERMITIDOS.join(", ")}` }, 415);
    if (tamanoBytes > TAMANO_MAXIMO) return c.json({ error: "El archivo supera el máximo de 25 MB" }, 413);
    // La clave se genera aquí: nunca contiene el nombre que mandó el cliente.
    const clave = `${crypto.randomUUID()}.${EXTENSION_POR_TIPO[tipo as keyof typeof EXTENSION_POR_TIPO]}`;
    const destino = await almacen.urlSubida(clave, tipo);
    const [fila] = await db.insert(archivo).values({ tipo, clave, nombreOriginal: basename(nombre), tamanoBytes, subidoPor: c.get("usuario")!.id }).returning();
    return c.json({ id: fila!.id, ...destino });
  });

  r.get("/:id/url", requiereSesion, async (c) => {
    const [fila] = await db.select().from(archivo).where(eq(archivo.id, c.req.param("id")));
    if (!fila) throw new ErrorDominio("Archivo no encontrado", "no_encontrado");
    return c.json({ url: await almacen.urlLectura(fila.clave), tipo: fila.tipo, nombre: fila.nombreOriginal });
  });

  return r;
}
