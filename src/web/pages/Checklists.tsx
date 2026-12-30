import { useState, type FormEvent } from "react";
import { api } from "../api";
import { useSesion } from "../sesion";
import { puede } from "../../domain/permisos";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { Boton, Mensaje, Tarjeta } from "../ui";
import { mensajeDe, useCarga } from "../useApi";

interface Lista { norma: string; version: number | null; puntos: { clave: string; texto: string; orden: number }[] }
const NORMAS = [{ valor: "minedu_ebr", texto: "MINEDU (EBR)" }, { valor: "expediente", texto: "Expediente del cliente" }];

export function Checklists() {
  const { usuario } = useSesion();
  const [norma, setNorma] = useState("minedu_ebr");
  const { datos, error, recargar } = useCarga<Lista>(`/api/checklists/${norma}`);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const editor = usuario ? puede(usuario.rol, "checklist.editar") : false;

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const lineas = (e.currentTarget.elements.namedItem("puntos") as HTMLTextAreaElement).value.split("\n").map((l) => l.trim()).filter(Boolean);
    setErrorForm(null); setAviso(null);
    if (lineas.length === 0) { setErrorForm("Escribe al menos un punto"); return; }
    // Un punto que no cambió de texto conserva su clave, para no perder las revisiones ya hechas.
    const claves = new Map((datos?.puntos ?? []).map((p) => [p.texto, p.clave]));
    try {
      const nueva = await api<Lista>(`/api/checklists/${norma}`, { method: "PUT", body: JSON.stringify({ puntos: lineas.map((texto) => ({ texto, clave: claves.get(texto) })) }) });
      setAviso(`Versión ${nueva.version} guardada`);
      recargar();
    } catch (err) {
      setErrorForm(mensajeDe(err));
    }
  }

  const texto = (datos?.puntos ?? []).map((p) => p.texto).join("\n");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Checklists</h1>
      <div><GlassTabs aria-label="Norma" value={norma} onValueChange={(v) => { setNorma(v); setAviso(null); setErrorForm(null); }} options={NORMAS.map((n) => ({ value: n.valor, label: n.texto }))} /></div>
      {error && <Mensaje>{error}</Mensaje>}
      {datos && (
        <Tarjeta>
          <p className="mb-3 text-sm text-gray-600">
            {datos.version === null ? "Esta norma todavía no tiene lista" : `Versión vigente: ${datos.version}`}
          </p>
          {editor ? (
            <form key={`${norma}-${datos.version}`} onSubmit={guardar} className="flex flex-col gap-3">
              <label htmlFor="puntos" className="text-sm font-medium text-gray-700">Puntos de la lista (uno por línea)</label>
              <textarea id="puntos" name="puntos" rows={10} defaultValue={texto} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-base" />
              <p className="text-xs text-gray-600">Guardar crea una versión nueva. Las revisiones ya hechas guardan la versión con la que se hicieron (las anteriores a este dato no la tienen anotada).</p>
              {errorForm && <Mensaje>{errorForm}</Mensaje>}
              {aviso && <Mensaje tono="aviso">{aviso}</Mensaje>}
              <div><Boton type="submit">Guardar nueva versión</Boton></div>
            </form>
          ) : (
            <ol className="list-decimal pl-5">{datos.puntos.map((p) => <li key={p.clave}>{p.texto}</li>)}</ol>
          )}
        </Tarjeta>
      )}
    </div>
  );
}
