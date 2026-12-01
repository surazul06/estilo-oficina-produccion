import { useState } from "react";
import { Boton } from "../ui";

interface Props { url: string | null; tipo: string | null; nombre: string | null; pagina?: number | null }

const PASOS = [50, 100, 150, 200, 300, 400];

/** Muestra un plano o ficha: PDF en un marco (en su página) o imagen con zoom. */
export function VisorPlano({ url, tipo, nombre, pagina }: Props) {
  const [zoom, setZoom] = useState(100);
  if (!url) {
    return <div className="grid min-h-48 place-items-center rounded-xl border border-dashed border-stone-300 p-6 text-center text-stone-600 dark:border-stone-600">Este ítem no tiene plano adjunto</div>;
  }
  const titulo = `Plano ${nombre ?? ""}`.trim();
  const esPdf = tipo === "application/pdf";
  const mover = (dir: 1 | -1) => setZoom((z) => {
    const i = PASOS.indexOf(z);
    return PASOS[Math.min(PASOS.length - 1, Math.max(0, i + dir))]!;
  });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {!esPdf && (
          <>
            <Boton variante="suave" aria-label="Alejar" onClick={() => mover(-1)}>−</Boton>
            <Boton variante="suave" aria-label="Acercar" onClick={() => mover(1)}>+</Boton>
            <Boton variante="suave" aria-label="Restablecer zoom" onClick={() => setZoom(100)}>{zoom} %</Boton>
          </>
        )}
        <a className="text-sm text-amber-800 underline dark:text-amber-300" href={url} target="_blank" rel="noreferrer">Abrir en otra pestaña</a>
      </div>
      {esPdf
        ? <iframe title={titulo} src={pagina ? `${url}#page=${pagina}` : url} className="h-[70vh] w-full rounded-xl border border-stone-200 bg-white dark:border-stone-700" />
        : (
          <div className="max-h-[70vh] overflow-auto rounded-xl border border-stone-200 bg-white dark:border-stone-700">
            <img src={url} alt={titulo} style={{ width: `${zoom}%`, maxWidth: "none" }} />
          </div>
        )}
    </div>
  );
}
