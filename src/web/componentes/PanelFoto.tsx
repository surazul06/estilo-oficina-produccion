import { useState } from "react";
import { api } from "../api";
import { Boton } from "../ui";
import { mensajeDe } from "../useApi";
import { SubirArchivo } from "./SubirArchivo";

interface Opcion { url: string; titulo: string; fuente: string }

/** Foto de un material: Almacén busca opciones en internet y elige una, o sube una propia. */
export function PanelFoto({ id, nombre, alGuardar }: { id: string; nombre: string; alGuardar: () => void }) {
  const [opciones, setOpciones] = useState<Opcion[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [guardando, setGuardando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function buscar(q: string) {
    setBuscando(true); setError(null);
    try {
      const r = await api<{ opciones: Opcion[] }>(`/api/materiales/${id}/fotos?q=${encodeURIComponent(q)}`);
      setOpciones(r.opciones);
    } catch (e) { setError(mensajeDe(e)); } finally { setBuscando(false); }
  }
  async function usar(o: Opcion) {
    setGuardando(o.url); setError(null);
    try {
      await api(`/api/materiales/${id}/foto-web`, { method: "POST", body: JSON.stringify({ url: o.url }) });
      alGuardar();
    } catch (e) { setError(mensajeDe(e)); setGuardando(null); }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-gray-800">Foto del material</p>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void buscar(String(new FormData(e.currentTarget).get("q") ?? "")); }}>
        <label className="flex flex-col gap-1 text-sm text-gray-700">
          Buscar en internet
          <input name="q" defaultValue={nombre} className="min-h-10 w-64 max-w-full rounded-md border border-gray-300 bg-white px-3 text-base" />
        </label>
        <Boton type="submit" disabled={buscando}>{buscando ? "Buscando…" : "Buscar foto"}</Boton>
      </form>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {opciones && opciones.length === 0 && <p className="text-sm text-gray-600">No encontré fotos con ese nombre. Prueba con otra palabra o sube una propia.</p>}
      {opciones && opciones.length > 0 && (
        <>
          <p className="text-xs text-gray-600">Toca la que más se parezca. Son fotos de uso libre; revisa que sea el producto correcto.</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {opciones.map((o) => (
              <li key={o.url}>
                <button type="button" disabled={guardando !== null} onClick={() => void usar(o)} aria-label={`Usar esta foto: ${o.titulo || "sin título"}`}
                  className="block w-full overflow-hidden rounded-md border border-gray-200 bg-white hover:border-blue-500 disabled:opacity-60">
                  <img src={o.url} alt={o.titulo} loading="lazy" className="aspect-square w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="border-t border-blue-100 pt-3">
        <p className="mb-1 text-xs text-gray-600">O sube una foto tuya:</p>
        <SubirArchivo etiqueta={`Foto de ${nombre}`} tipos="imagen" id={`foto-${id}`}
          alSubir={async (archivoId) => { await api(`/api/materiales/${id}/imagen`, { method: "PUT", body: JSON.stringify({ archivoId }) }); alGuardar(); }} />
      </div>
    </div>
  );
}
