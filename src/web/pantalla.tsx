import { lazy, type ComponentType } from "react";
import { Boton, Mensaje } from "./ui";

/** Se cortó la conexión o se publicó una versión nueva mientras la página estaba abierta: el archivo de la pantalla ya no está. */
function NoCargo() {
  return (
    <div className="flex flex-col items-start gap-3">
      <Mensaje>No se pudo abrir esta pantalla. Revisa tu conexión y recarga la página.</Mensaje>
      <Boton onClick={() => window.location.reload()}>Recargar</Boton>
    </div>
  );
}

/** Una pantalla que se descarga solo cuando se abre. */
export function pantalla<P extends object>(cargar: () => Promise<ComponentType<P>>) {
  return lazy(() => cargar().then((c) => ({ default: c }), () => ({ default: NoCargo as ComponentType<P> })));
}
