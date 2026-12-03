import { useState, type ChangeEvent } from "react";
import { subirArchivo } from "../subida";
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
      const id = await subirArchivo(archivo);
      await alSubir(id);
      setEstado("listo");
    } catch (err) {
      setEstado("libre");
      setError(mensajeDe(err));
    }
    e.target.value = "";
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-gray-700">{etiqueta}</label>
      <div className="flex flex-wrap items-center gap-3">
        <input id={id} type="file" accept={permitidos.join(",")} onChange={(e) => void elegido(e)} disabled={estado === "subiendo"} className="text-sm" />
        {/* En el celular abre la cámara; en la computadora abre el selector de archivos como siempre. */}
        <label className="cursor-pointer rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 has-[:disabled]:opacity-50">
          Tomar foto
          <input type="file" accept="image/*" capture="environment" aria-label={`Tomar foto de ${etiqueta}`} onChange={(e) => void elegido(e)} disabled={estado === "subiendo"} className="sr-only" />
        </label>
      </div>
      {estado === "subiendo" && <p role="status" className="text-sm text-gray-600">Subiendo…</p>}
      {estado === "listo" && <p role="status" className="text-sm text-emerald-700">Archivo subido</p>}
      {error && <Mensaje>{error}</Mensaje>}
    </div>
  );
}
