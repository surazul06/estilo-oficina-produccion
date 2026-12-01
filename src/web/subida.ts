import { api, ErrorApi } from "./api";

/** Sube un archivo directo al almacenamiento (no pasa por la API) y devuelve su id. Lanza con un mensaje en español. */
export async function subirArchivo(archivo: File): Promise<string> {
  const destino = await api<{ id: string; url: string; metodo: "PUT" | "POST" }>("/api/archivos/subida", {
    method: "POST", body: JSON.stringify({ nombre: archivo.name, tipo: archivo.type, tamanoBytes: archivo.size }),
  });
  let res: Response;
  try {
    res = await fetch(destino.url, { method: destino.metodo, headers: { "content-type": archivo.type }, body: archivo });
  } catch {
    throw new ErrorApi(0, "No hay conexión con el servidor. Revisa tu conexión e inténtalo de nuevo");
  }
  if (!res.ok) {
    const cuerpo = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ErrorApi(res.status, cuerpo?.error ?? "No se pudo subir el archivo. Inténtalo de nuevo");
  }
  return destino.id;
}
