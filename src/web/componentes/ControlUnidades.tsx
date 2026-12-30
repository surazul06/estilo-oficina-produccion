import { useEffect, useRef, useState } from "react";
import { estadoDeArea } from "../../domain/avance";
import { ETIQUETA_ESTADO_AVANCE, TONO_AVANCE } from "../formato";
import { Boton, Campo, rellenoDe } from "../ui";

type Estado = keyof typeof ETIQUETA_ESTADO_AVANCE;

/** Estado de un área con sus unidades terminadas («12 de 20»). Planta suma de a una, marca todas o escribe el número. */
export function ControlUnidades({ terminadas: guardadas, cantidad, nombre, puedeCambiar, alCambiar }: {
  terminadas: number; cantidad: number; estado?: Estado; nombre: string; puedeCambiar: boolean; alCambiar: (terminadas: number) => void | Promise<void>;
}) {
  // El número se actualiza al tocar, sin esperar al servidor: así varios toques seguidos de «+1» se acumulan en vez de pisarse.
  const [terminadas, setTerminadas] = useState(guardadas);
  const pendientes = useRef(0);
  // Los guardados salen de uno en uno: si dos viajaran a la vez, el servidor podría escribirlos al revés y se perdería un toque.
  const cola = useRef<Promise<void>>(Promise.resolve());
  const fallo = useRef(false);
  const servidor = useRef(guardadas);
  servidor.current = guardadas;
  useEffect(() => { if (pendientes.current === 0) setTerminadas(guardadas); }, [guardadas]);
  const estado = estadoDeArea(terminadas, cantidad);
  const fijar = (n: number) => {
    const valor = Math.max(0, Math.min(cantidad, Math.round(n)));
    setTerminadas(valor);
    pendientes.current++;
    // Si el servidor rechaza el cambio, el número vuelve a lo que tiene guardado (no se queda mostrando algo que no se guardó).
    cola.current = cola.current.then(() => alCambiar(valor)).catch(() => { fallo.current = true; }).finally(() => {
      pendientes.current--;
      if (pendientes.current === 0 && fallo.current) { fallo.current = false; setTerminadas(servidor.current); }
    });
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-md px-3 py-1 text-sm font-semibold ${rellenoDe(TONO_AVANCE[estado])}`}>{ETIQUETA_ESTADO_AVANCE[estado]}</span>
        <span className="text-base font-semibold text-gray-900">{`${terminadas} de ${cantidad} terminadas`}</span>
      </div>
      {puedeCambiar && (
        <div className="flex flex-wrap items-end gap-2">
          <Boton variante="suave" className="py-3 text-base" aria-label={`Quitar una unidad terminada de ${nombre}`} disabled={terminadas <= 0} onClick={() => fijar(terminadas - 1)}>−1</Boton>
          <Boton className="py-3 text-base" aria-label={`Sumar una unidad terminada de ${nombre}`} disabled={terminadas >= cantidad} onClick={() => fijar(terminadas + 1)}>+1</Boton>
          <Boton variante="exito" className="py-3 text-base" aria-label={`Marcar todas terminadas de ${nombre}`} disabled={terminadas >= cantidad} onClick={() => fijar(cantidad)}>Todas</Boton>
          <form key={terminadas} className="flex items-end gap-2" onSubmit={(e) => {
            e.preventDefault();
            const v = (e.currentTarget.elements.namedItem("unidades") as HTMLInputElement).value.trim();
            if (v !== "" && Number.isFinite(Number(v))) fijar(Number(v));
          }}>
            <Campo etiqueta="Unidades terminadas" id={`unidades-${nombre}`} name="unidades" type="number" min={0} max={cantidad} step={1} defaultValue={terminadas} className="w-24" aria-label={`Unidades terminadas de ${nombre}`} />
            <Boton type="submit" variante="suave" className="py-3 text-base" aria-label={`Guardar unidades de ${nombre}`}>Guardar</Boton>
          </form>
        </div>
      )}
    </div>
  );
}
