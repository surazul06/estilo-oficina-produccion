import type { ZodType } from "zod";

export class ErrorApi extends Error {
  constructor(readonly status: number, readonly mensaje: string) {
    super(mensaje);
    this.name = "ErrorApi";
  }
}

const MENSAJE_POR_ESTADO: Record<number, string> = {
  401: "Inicia sesión para continuar",
  403: "No tienes permiso para hacer esto",
  404: "No se encontró lo que buscabas",
  409: "Alguien cambió esto mientras lo editabas. Recarga e inténtalo de nuevo",
  413: "El archivo es demasiado grande",
  415: "Ese tipo de archivo no está permitido",
};

/** Llama a la API y devuelve el JSON. Cualquier fallo sale como ErrorApi con un mensaje en español. */
export async function api<T = unknown>(ruta: string, opciones: RequestInit & { esquema?: ZodType<T> } = {}): Promise<T> {
  const { esquema, ...init } = opciones;
  const cabeceras = new Headers(init.headers);
  if (typeof init.body === "string" && !cabeceras.has("content-type")) cabeceras.set("content-type", "application/json");

  let res: Response;
  try {
    res = await fetch(ruta, { ...init, headers: cabeceras });
  } catch {
    throw new ErrorApi(0, "No hay conexión con el servidor. Revisa tu conexión e inténtalo de nuevo");
  }

  const cuerpo: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const delServidor = (cuerpo as { error?: unknown } | null)?.error;
    throw new ErrorApi(res.status, typeof delServidor === "string" ? delServidor : MENSAJE_POR_ESTADO[res.status] ?? "Hubo un problema en el servidor. Inténtalo de nuevo en un momento");
  }
  if (!esquema) return cuerpo as T;
  const r = esquema.safeParse(cuerpo);
  if (!r.success) throw new ErrorApi(res.status, "Respuesta inesperada del servidor");
  return r.data;
}
