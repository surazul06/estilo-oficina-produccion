import { useState, type ChangeEvent } from "react";
import { api, ErrorApi } from "../api";
import { Mensaje } from "../ui";
import { mensajeDe } from "../useApi";

const IMAGENES = ["image/jpeg", "image/png", "image/webp"];
const MAXIMO = 25 * 1024 * 1024;

interface Props {
  etiqueta: string;
  /** "imagen": fotos (JPEG, PNG, WebP). "plano": además PDF. */
  tipos: "imagen" | "plano";
  /** Recibe el id del archivo ya subido; si lanza, el mensaje se muestra. */
  alSubir: (archivoId: string) => Promise<void>;
  id?: string;
}

/** Sube un archivo directo al almacenamiento (no pasa por la API) y avisa con el id del archivo. */
export function SubirArchivo({ etiqueta, tipos, alSubir, id = `subir-${etiqueta.replace(/\W+/g, "-").toLowerCase()}` }: Props) {
  const [estado, setEstado] = useState<"libre" | "subiendo" | "listo">("libre");
  const [error, setError] = useState<string | null>(null);
  const permitidos = tipos === "imagen" ? IMAGENES : [...IMAGENES, "application/pdf"];

  async function elegido(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setError(null);
    if (!permitidos.includes(archivo.type)) {
      setEstado("libre");
      setError(tipos === "imagen" ? "Solo se aceptan imágenes JPEG, PNG o WebP" : "Solo se aceptan PDF o imágenes JPEG, PNG o WebP");
      return;
    }
    if (archivo.size > MAXIMO) { setEstado("libre"); setError("El archivo supera el máximo de 25 MB"); return; }

    setEstado("subiendo");
    try {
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
      await alSubir(destino.id);
      setEstado("listo");
    } catch (err) {
      setEstado("libre");
      setError(mensajeDe(err));
    }
    e.target.value = "";
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-stone-700 dark:text-stone-300">{etiqueta}</label>
      <input id={id} type="file" accept={permitidos.join(",")} onChange={(e) => void elegido(e)} disabled={estado === "subiendo"} className="text-sm" />
      {estado === "subiendo" && <p role="status" className="text-sm text-stone-600">Subiendo…</p>}
      {estado === "listo" && <p role="status" className="text-sm text-emerald-700">Archivo subido</p>}
      {error && <Mensaje>{error}</Mensaje>}
    </div>
  );
}
