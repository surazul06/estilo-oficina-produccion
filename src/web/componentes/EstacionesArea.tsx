import { estadoDeArea } from "../../domain/avance";
import { ETIQUETA_ESTACION } from "../formato";
import { Boton } from "../ui";
import { ControlUnidades } from "./ControlUnidades";

/** Las estaciones de un área de un ítem, cada una con sus unidades terminadas («Corte: 12 de 20»). */
export function EstacionesArea({ nombre, estaciones, cantidad, puedeCambiar, alCambiar, alMarcarTodo }: {
  /** Nombre que identifica el ítem en los controles (para lectores de pantalla y botones). */
  nombre: string;
  estaciones: { estacion: string; terminadas: number }[];
  cantidad: number;
  puedeCambiar: boolean;
  alCambiar: (estacion: string, terminadas: number) => void | Promise<void>;
  /** Atajo para dar toda el área por hecha; si no se pasa, no se muestra. */
  alMarcarTodo?: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-3">
        {estaciones.map((e) => {
          const etiqueta = ETIQUETA_ESTACION[e.estacion] ?? e.estacion;
          return (
            <li key={e.estacion} className="flex flex-col gap-1 border-t border-gray-100 pt-3 first:border-0 first:pt-0">
              <span className="text-sm font-semibold uppercase tracking-wide text-gray-600">{etiqueta}</span>
              <ControlUnidades terminadas={e.terminadas} cantidad={cantidad} estado={estadoDeArea(e.terminadas, cantidad)}
                nombre={`${nombre} · ${etiqueta}`} puedeCambiar={puedeCambiar} alCambiar={(n) => alCambiar(e.estacion, n)} />
            </li>
          );
        })}
      </ol>
      {puedeCambiar && alMarcarTodo && <div><Boton variante="exito" aria-label={`Marcar toda el área de ${nombre}`} onClick={alMarcarTodo}>Marcar toda el área</Boton></div>}
    </div>
  );
}
