import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const juntar = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export type Tono = "neutro" | "ok" | "aviso" | "error" | "info";

/** Colores de estado al estilo de un tablero de producción: verde = bien, amarillo = ojo, rojo = falta, gris = sin empezar. */
const RELLENO: Record<Tono, string> = {
  neutro: "bg-gray-200 text-gray-800",
  ok: "bg-emerald-600 text-white",
  aviso: "bg-amber-300 text-amber-950",
  error: "bg-red-600 text-white",
  info: "bg-blue-100 text-blue-900",
};
const SUAVE: Record<Tono, string> = {
  neutro: "bg-gray-100 text-gray-700",
  ok: "bg-emerald-100 text-emerald-800",
  aviso: "bg-amber-100 text-amber-900",
  error: "bg-red-100 text-red-800",
  info: "bg-blue-100 text-blue-800",
};
export const rellenoDe = (t: Tono) => RELLENO[t];

export function Boton({ variante = "primario", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "primario" | "suave" | "peligro" | "exito" }) {
  const estilos = {
    primario: "bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-300 disabled:text-gray-500",
    suave: "border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 disabled:text-gray-400",
    peligro: "bg-red-600 text-white hover:bg-red-700 disabled:bg-gray-300",
    exito: "bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-gray-300",
  }[variante];
  return <button className={juntar("rounded-md px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed", estilos, className)} {...p} />;
}

const CAMPO = "rounded-md border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 placeholder:text-gray-400";

export function Campo({ etiqueta, id, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; id: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-gray-500">{etiqueta}</label>
      <input id={id} className={juntar(CAMPO, className)} {...p} />
    </div>
  );
}

export function Selector({ etiqueta, id, opciones, className, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { etiqueta: string; id: string; opciones: { valor: string; texto: string }[] }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-gray-500">{etiqueta}</label>
      <select id={id} className={juntar(CAMPO, className)} {...p}>
        {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
      </select>
    </div>
  );
}

export function Tarjeta({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={juntar("rounded-lg border border-gray-200 bg-white p-4 shadow-sm", className)}>{children}</div>;
}

/** Pastilla de estado. */
export function Etiqueta({ tono = "neutro", children }: { tono?: Tono; children: ReactNode }) {
  return <span className={juntar("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", SUAVE[tono])}>{children}</span>;
}

/** Estado grande, como el botón de estado de una orden (arriba a la derecha de la ficha). */
export function EstadoGrande({ tono = "neutro", children }: { tono?: Tono; children: ReactNode }) {
  return <span className={juntar("inline-flex rounded-md px-4 py-2 text-sm font-semibold", RELLENO[tono])}>{children}</span>;
}

export function Mensaje({ tono = "error", children }: { tono?: "error" | "aviso"; children: ReactNode }) {
  const t = tono === "error" ? "border-red-300 bg-red-50 text-red-900" : "border-amber-300 bg-amber-50 text-amber-950";
  return <p role={tono === "error" ? "alert" : "status"} className={juntar("rounded-md border px-3 py-2 text-sm", t)}>{children}</p>;
}

/** Píldora de ubicación, como «MAKE › SCHEDULE»: lleva el enlace de regreso. */
export function Ubicacion({ children }: { children: ReactNode }) {
  return <div className="inline-flex w-fit items-center rounded-full border border-gray-200 bg-white px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-gray-700 shadow-sm [&_a]:text-gray-700 [&_a]:no-underline [&_a:hover]:text-blue-700">{children}</div>;
}

/** Dato con su etiqueta chica arriba y subrayado suave, como la cuadrícula de datos de una orden. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="border-b border-gray-200 pb-1">
      <p className="text-xs text-gray-500">{etiqueta}</p>
      <div className="text-base font-medium text-gray-900">{children}</div>
    </div>
  );
}

/** Franja de pestañas azul grisácea con la activa en blanco. */
export function Pestanas<T extends string>({ valor, opciones, alCambiar, etiqueta }: { valor: T; opciones: { valor: T; texto: string }[]; alCambiar: (v: T) => void; etiqueta: string }) {
  return (
    <div role="tablist" aria-label={etiqueta} className="flex gap-1 rounded-md bg-slate-200 p-1">
      {opciones.map((o) => (
        <button key={o.valor} role="tab" aria-selected={o.valor === valor} onClick={() => alCambiar(o.valor)}
          className={juntar("rounded px-4 py-2 text-sm font-semibold", o.valor === valor ? "bg-white text-gray-900 shadow-sm" : "text-slate-600 hover:text-gray-900")}>{o.texto}</button>
      ))}
    </div>
  );
}

/** Tabla densa de encabezado gris; en pantallas angostas se vuelve una lista de tarjetas. */
export function Tabla({ columnas, children }: { columnas: string[]; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm max-md:border-0 max-md:bg-transparent max-md:shadow-none">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="max-md:hidden">
          <tr className="border-b border-gray-200 bg-gray-100 text-xs font-semibold uppercase tracking-wide text-gray-500">
            {columnas.map((c) => <th key={c} scope="col" className="px-3 py-2.5">{c}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Fila({ children, borde }: { children: ReactNode; borde?: Tono }) {
  const color = borde ? { neutro: "border-l-gray-400", ok: "border-l-emerald-600", aviso: "border-l-amber-400", error: "border-l-red-600", info: "border-l-blue-500" }[borde] : "";
  return (
    <tr className={juntar("border-b border-gray-100 align-middle last:border-b-0 hover:bg-blue-50/40", "max-md:mb-3 max-md:block max-md:rounded-lg max-md:border max-md:border-gray-200 max-md:bg-white max-md:p-3 max-md:shadow-sm", borde && `max-md:border-l-4 ${color}`)}>{children}</tr>
  );
}
/** `tono` pinta la celda completa (verde, amarillo, rojo, gris), como las columnas de estado de un tablero. */
export function Celda({ etiqueta, children, tono }: { etiqueta: string; children: ReactNode; tono?: Tono }) {
  return (
    <td data-etiqueta={etiqueta}
      className={juntar(
        tono ? `px-3 py-2 text-center font-semibold ${RELLENO[tono]} max-md:rounded` : "px-3 py-2.5",
        "max-md:flex max-md:items-center max-md:justify-between max-md:gap-3 max-md:py-1.5 max-md:before:text-xs max-md:before:font-medium max-md:before:text-gray-500 max-md:before:content-[attr(data-etiqueta)]",
      )}>
      <span>{children}</span>
    </td>
  );
}
