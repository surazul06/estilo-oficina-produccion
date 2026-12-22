import { api, ErrorApi } from "./api";

export type SubirABlob = (pathname: string, archivo: File, archivoId: string, acceso?: "private") => Promise<{ url: string }>;

/** Sube a Vercel Blob con el token acotado que entrega la API. La librería se carga solo cuando hace falta. */
let subirABlob: SubirABlob = async (pathname, archivo, archivoId, acceso) => {
  const { upload } = await import("@vercel/blob/client");
  return upload(pathname, archivo, { access: acceso ?? "public", handleUploadUrl: "/api/archivos/blob", clientPayload: JSON.stringify({ archivoId }) });
};
/** Solo para pruebas: cambia la subida a Blob por una que no necesita internet. */
export function usarSubidaABlob(nueva: SubirABlob) { subirABlob = nueva; }

interface Destino { id: string; url?: string; metodo?: "PUT" | "POST"; modo?: "blob"; pathname?: string; acceso?: "private" }

/** Sube un archivo directo al almacenamiento (no pasa por la API) y devuelve su id. Lanza con un mensaje en español. */
export async function subirArchivo(archivo: File): Promise<string> {
  const destino = await api<Destino>("/api/archivos/subida", {
    method: "POST", body: JSON.stringify({ nombre: archivo.name, tipo: archivo.type, tamanoBytes: archivo.size }),
  });

  if (destino.modo === "blob") {
    let direccion: string;
    try {
      direccion = (await subirABlob(destino.pathname!, archivo, destino.id, destino.acceso)).url;
    } catch {
      throw new ErrorApi(0, "No se pudo subir el archivo. Revisa tu conexión e inténtalo de nuevo");
    }
    await api(`/api/archivos/${destino.id}/confirmar`, { method: "POST", body: JSON.stringify({ url: direccion }) });
    return destino.id;
  }

  let res: Response;
  try {
    res = await fetch(destino.url!, { method: destino.metodo, headers: { "content-type": archivo.type }, body: archivo });
  } catch {
    throw new ErrorApi(0, "No hay conexión con el servidor. Revisa tu conexión e inténtalo de nuevo");
  }
  if (!res.ok) {
    const cuerpo = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ErrorApi(res.status, cuerpo?.error ?? "No se pudo subir el archivo. Inténtalo de nuevo");
  }
  return destino.id;
}
