// Función de Vercel (Node). Se empaqueta con `bun run empacar` en api/index.mjs, que es lo que Vercel ejecuta.
import { getRequestListener } from "@hono/node-server";
import type { IncomingMessage, ServerResponse } from "node:http";
import { crearAppProduccion } from "../src/produccion";

let escuchar: ReturnType<typeof getRequestListener> | undefined;

export default async function manejador(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    escuchar ??= getRequestListener(crearAppProduccion(process.env).fetch);
  } catch (e) {
    // Falta una variable de entorno: se dice cuál, en la propia respuesta, para verlo desde el navegador.
    res.statusCode = 500;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: `Configuración incompleta: ${e instanceof Error ? e.message : String(e)}` }));
    return;
  }
  return escuchar(req, res);
}
