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

  const MENSAJE_GENERICO = "Hubo un problema en el servidor. Inténtalo de nuevo en un momento";
  const texto = await res.text().catch(() => "");
  let cuerpo: unknown = null;
  let esJson = texto === "";
  if (texto !== "") { try { cuerpo = JSON.parse(texto); esJson = true; } catch { /* no era JSON */ } }
  if (!res.ok) {
    // El texto del servidor solo se muestra en errores de negocio (4xx): en un 5xx puede traer detalles internos.
    const delServidor = (cuerpo as { error?: unknown } | null)?.error;
    const propio = res.status < 500 && typeof delServidor === "string" ? delServidor : undefined;
    throw new ErrorApi(res.status, propio ?? MENSAJE_POR_ESTADO[res.status] ?? MENSAJE_GENERICO);
  }
  // Un éxito que no es JSON (una página de inicio de sesión de un proxy, por ejemplo) no es un dato válido.
  if (!esJson || (texto === "" && res.status !== 204)) throw new ErrorApi(res.status, "Respuesta inesperada del servidor");
  if (!esquema) return cuerpo as T;
  const r = esquema.safeParse(cuerpo);
  if (!r.success) throw new ErrorApi(res.status, "Respuesta inesperada del servidor");
  return r.data;
}
