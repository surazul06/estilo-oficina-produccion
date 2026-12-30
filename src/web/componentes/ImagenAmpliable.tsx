import { useEffect, useState } from "react";

/** Miniatura que al pulsarla se abre en grande (Escape, «Cerrar» o pulsar fuera la cierran). */
export function ImagenAmpliable({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [abierta, setAbierta] = useState(false);
  useEffect(() => {
    if (!abierta) return;
    const alTeclear = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierta(false); };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [abierta]);

  return (
    <>
      <button type="button" aria-label={`Ampliar ${alt}`} onClick={() => setAbierta(true)} className="cursor-zoom-in rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        <img loading="lazy" decoding="async" src={src} alt={alt} className={className} />
      </button>
      {abierta && (
        <div role="dialog" aria-modal="true" aria-label={alt} data-testid="fondo-imagen" onClick={() => setAbierta(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/80 p-4">
          <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
            <a href={src} target="_blank" rel="noreferrer" className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-100">Abrir en otra pestaña</a>
            <button type="button" onClick={() => setAbierta(false)} className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-100">Cerrar</button>
          </div>
          <img src={src} alt={alt} onClick={(e) => e.stopPropagation()} className="max-h-[80vh] max-w-full rounded-lg bg-white object-contain shadow-xl" />
        </div>
      )}
    </>
  );
}
