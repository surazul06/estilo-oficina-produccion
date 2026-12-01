import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

const juntar = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export function Boton({ variante = "primario", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "primario" | "suave" | "peligro" }) {
  const estilos = {
    primario: "bg-amber-700 text-white hover:bg-amber-800 disabled:bg-stone-300 disabled:text-stone-500",
    suave: "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 disabled:text-stone-400 dark:bg-stone-800 dark:text-stone-100 dark:border-stone-600",
    peligro: "bg-red-700 text-white hover:bg-red-800 disabled:bg-stone-300",
  }[variante];
  return <button className={juntar("rounded-lg px-4 py-2 text-sm font-medium transition-colors", estilos, className)} {...p} />;
}

export function Campo({ etiqueta, id, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; id: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-stone-700 dark:text-stone-300">{etiqueta}</label>
      <input id={id} className={juntar("rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-stone-900 dark:bg-stone-800 dark:text-stone-100 dark:border-stone-600", className)} {...p} />
    </div>
  );
}

export function Tarjeta({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={juntar("rounded-xl border border-stone-200 bg-white p-4 shadow-sm dark:bg-stone-900 dark:border-stone-700", className)}>{children}</div>;
}

export function Etiqueta({ tono = "neutro", children }: { tono?: "neutro" | "ok" | "aviso" | "error"; children: ReactNode }) {
  const t = {
    neutro: "bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300",
    ok: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200",
    aviso: "bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100",
    error: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
  }[tono];
  return <span className={juntar("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", t)}>{children}</span>;
}

export function Mensaje({ tono = "error", children }: { tono?: "error" | "aviso"; children: ReactNode }) {
  const t = tono === "error" ? "border-red-300 bg-red-50 text-red-900" : "border-amber-300 bg-amber-50 text-amber-950";
  return <p role={tono === "error" ? "alert" : "status"} className={juntar("rounded-lg border px-3 py-2 text-sm", t)}>{children}</p>;
}
