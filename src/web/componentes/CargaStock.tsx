import { useRef, useState, type ChangeEvent } from "react";
import { api } from "../api";
import type { AccionFila, FilaCarga } from "../../domain/carga-stock";
import { Boton, Celda, Etiqueta, Fila, Mensaje, Tabla, Tarjeta, type Tono } from "../ui";
import { leerTexto, mensajeDe } from "../useApi";

interface Respuesta { aplicado: boolean; errorGeneral: string | null; resumen: Record<AccionFila, number>; filas: FilaCarga[] }
const TEXTO: Record<AccionFila, string> = { crea: "Nuevo", actualiza: "Cambia", sin_cambio: "Sin cambio", no_encontrado: "No existe", error: "Error" };
const TONO: Record<AccionFila, Tono> = { crea: "ok", actualiza: "info", sin_cambio: "neutro", no_encontrado: "aviso", error: "error" };
const PLANTILLA = `data:text/csv;charset=utf-8,${encodeURIComponent("material,color,cantidad,unidad,ubicacion\n")}`;
const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n));

/** Carga el stock desde un Excel (pegando las celdas) o un CSV. Siempre muestra primero qué cambiaría; nada se escribe hasta confirmar. */
export function CargaStock({ alAplicar }: { alAplicar: () => void }) {
  const [texto, setTexto] = useState("");
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const cambiar = (nuevo: string) => { setTexto(nuevo); setRespuesta(null); setError(null); };
  async function elegido(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    try { const t = await leerTexto(archivo); if (areaRef.current) areaRef.current.value = t; cambiar(t); } catch (err) { setError(mensajeDe(err)); }
    e.target.value = "";
  }
  async function enviar(aplicar: boolean) {
    if (ocupado) return;
    setOcupado(true); setError(null);
    try {
      const r = await api<Respuesta>(`/api/stock/carga${aplicar ? "?aplicar=1" : ""}`, { method: "POST", headers: { "content-type": "text/plain" }, body: texto });
      setRespuesta(r);
      if (r.aplicado) alAplicar();
    } catch (err) { setError(mensajeDe(err)); } finally { setOcupado(false); }
  }

  const cambios = respuesta ? respuesta.resumen.crea + respuesta.resumen.actualiza : 0;
  return (
    <Tarjeta className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Actualizar stock desde Excel</h2>
      <p className="text-sm text-gray-600">
        Columnas: <strong>material</strong> y <strong>cantidad</strong> (obligatorias), y opcionales <strong>color</strong>, <strong>unidad</strong> y <strong>ubicacion</strong>. El material debe existir en la biblioteca con el mismo nombre.
        La cantidad <strong>reemplaza</strong> el stock de ese material y color (es un conteo, no se suma); lo que no está en el archivo no se toca. Primero verás qué cambiaría.
      </p>
      <label htmlFor="stock-texto" className="text-sm font-medium text-gray-700">Pega aquí las filas copiadas de Excel (con el encabezado)</label>
      <textarea id="stock-texto" ref={areaRef} defaultValue="" onInput={(e) => cambiar(e.currentTarget.value)} rows={5} className="rounded-md border border-gray-300 p-2 font-mono text-sm" />
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="stock-archivo" className="text-sm font-medium text-gray-700">o sube un archivo CSV</label>
        <input id="stock-archivo" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={(e) => void elegido(e)} className="text-sm" />
        <a href={PLANTILLA} download="plantilla-stock.csv" className="text-sm font-semibold text-blue-700 hover:underline">Descargar plantilla</a>
      </div>
      <div><Boton disabled={ocupado || texto.trim() === ""} onClick={() => void enviar(false)}>Ver vista previa</Boton></div>
      {error && <Mensaje>{error}</Mensaje>}
      {respuesta?.errorGeneral && <Mensaje>{respuesta.errorGeneral}</Mensaje>}
      {respuesta && !respuesta.errorGeneral && (
        <div className="flex flex-col gap-3">
          <p role="status" className="text-sm">
            {respuesta.aplicado ? "Stock actualizado. " : "Vista previa (todavía no se cambió nada). "}
            {respuesta.resumen.crea} nuevos · {respuesta.resumen.actualiza} cambian · {respuesta.resumen.sin_cambio} sin cambio · {respuesta.resumen.no_encontrado} no existen · {respuesta.resumen.error} con error
          </p>
          <Tabla columnas={["Fila", "Material", "Color", "Stock", "Qué pasa"]}>
            {respuesta.filas.map((f) => (
              <Fila key={f.fila} borde={TONO[f.accion]}>
                <Celda etiqueta="Fila">{f.fila}</Celda>
                <Celda etiqueta="Material">{f.material}{f.parecidos && f.parecidos.length > 0 && <span className="block text-xs text-gray-500">¿Será: {f.parecidos.join(", ")}?</span>}</Celda>
                <Celda etiqueta="Color">{f.color ?? "—"}</Celda>
                <Celda etiqueta="Stock">{f.cantidad === null ? "—" : `${num(f.antes)} → ${num(f.cantidad)}`}</Celda>
                <Celda etiqueta="Qué pasa"><Etiqueta tono={TONO[f.accion]}>{TEXTO[f.accion]}</Etiqueta>{f.mensaje && <span className="block text-xs text-gray-600">{f.mensaje}</span>}{f.ubicacion && f.ubicacion !== f.ubicacionAntes && <span className="block text-xs text-gray-600">Ubicación: {f.ubicacion}</span>}</Celda>
              </Fila>
            ))}
          </Tabla>
          {!respuesta.aplicado && (
            <div className="flex flex-wrap items-center gap-3">
              <Boton variante="exito" disabled={ocupado || cambios === 0} onClick={() => void enviar(true)}>{`Aplicar ${cambios} cambio${cambios === 1 ? "" : "s"}`}</Boton>
              {respuesta.resumen.error + respuesta.resumen.no_encontrado > 0 && <span className="text-sm text-gray-600">Las filas con error o que no existen se saltan.</span>}
            </div>
          )}
        </div>
      )}
    </Tarjeta>
  );
}
