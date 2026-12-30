import { useCallback, useEffect, useState } from "react";
import { api, ErrorApi } from "./api";

export const mensajeDe = (e: unknown): string =>
  e instanceof ErrorApi ? e.mensaje : e instanceof Error ? e.message : "Ocurrió un error inesperado";

/** Carga una ruta de la API al montar y cada vez que cambia; `recargar()` la pide de nuevo. */
export function useCarga<T>(ruta: string | null) {
  const [estado, setEstado] = useState<{ datos?: T; error?: string; cargando: boolean }>({ cargando: ruta !== null });
  const [vez, setVez] = useState(0);
  useEffect(() => {
    if (ruta === null) return;
    let vigente = true;
    setEstado((e) => (e.cargando && !e.error ? e : { ...e, cargando: true, error: undefined })); // si ya decía «cargando» no se vuelve a dibujar
    api<T>(ruta).then(
      (datos) => { if (vigente) setEstado({ datos, cargando: false }); },
      (e: unknown) => { if (vigente) setEstado({ error: mensajeDe(e), cargando: false }); },
    );
    return () => { vigente = false; };
  }, [ruta, vez]);
  const recargar = useCallback(() => setVez((v) => v + 1), []);
  return { ...estado, recargar };
}

/** Lee un archivo del navegador como texto. */
export function leerTexto(archivo: File): Promise<string> {
  if (typeof archivo.text === "function") return archivo.text();
  return new Promise((ok, falla) => {
    const lector = new FileReader();
    lector.onload = () => ok(String(lector.result ?? ""));
    lector.onerror = () => falla(new Error("No se pudo leer el archivo"));
    lector.readAsText(archivo);
  });
}
