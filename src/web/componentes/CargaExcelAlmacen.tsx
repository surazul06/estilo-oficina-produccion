import { useState, type ChangeEvent } from "react";
import { api } from "../api";
import type { FilaExcel } from "../../domain/excel-almacen";
import { Boton, Celda, Etiqueta, Fila, Mensaje, Tabla, Tarjeta, type Tono } from "../ui";
import { mensajeDe } from "../useApi";

interface Respuesta {
  aplicado: boolean; avisos: string[]; hojasOmitidas: string[]; filas: FilaExcel[];
  resumen: { materialesNuevos: number; actualiza: number; sinCambio: number; cambios: number };
}
const TONO: Record<FilaExcel["accion"], Tono> = { crea: "ok", actualiza: "info", sin_cambio: "neutro" };
const TEXTO: Record<FilaExcel["accion"], string> = { crea: "Nuevo", actualiza: "Cambia", sin_cambio: "Sin cambio" };
const num = (n: number | null) => (n === null ? "—" : new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n));
const dia = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" });

/** Sube el Excel oficial de Almacén (.xlsx). Primero muestra qué materiales y cantidades trae; nada se escribe hasta confirmar. */
export function CargaExcelAlmacen({ alAplicar }: { alAplicar: () => void }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(f: File, aplicar: boolean) {
    setOcupado(true); setError(null);
    try {
      const r = await api<Respuesta>(`/api/stock/excel${aplicar ? "?aplicar=1" : ""}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: await f.arrayBuffer() });
      setRespuesta(r);
      if (r.aplicado) alAplicar();
    } catch (err) { setError(mensajeDe(err)); setRespuesta(null); } finally { setOcupado(false); }
  }
  function elegido(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setArchivo(f); setRespuesta(null);
    void enviar(f, false);
  }

  const r = respuesta;
  return (
    <Tarjeta className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Cargar el Excel de Almacén</h2>
      <p className="text-sm text-gray-600">
        Sube el archivo que lleva el encargado de almacén (.xlsx, con las hojas de accesorios, insumos, vidrios y perfiles). Se toma el <strong>último día con datos</strong> de cada ítem como stock actual,
        se crean los materiales que no existan y la cantidad <strong>reemplaza</strong> la que hay. Las herramientas no se cargan. Primero verás qué cambiaría.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="excel-almacen" className="text-sm font-medium text-gray-700">Archivo Excel (.xlsx)</label>
        <input id="excel-almacen" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={elegido} disabled={ocupado} className="text-sm" />
      </div>
      {ocupado && !r && <p className="text-sm text-gray-600">Leyendo el archivo…</p>}
      {error && <Mensaje>{error}</Mensaje>}
      {r && (
        <div className="flex flex-col gap-3">
          <p role="status" className="text-sm">
            {r.aplicado ? "Listo, el stock quedó cargado. " : "Vista previa (todavía no se cambió nada). "}
            {r.resumen.materialesNuevos} materiales nuevos · {r.resumen.actualiza} stocks cambian · {r.resumen.sinCambio} sin cambio
          </p>
          {r.hojasOmitidas.length > 0 && <p className="text-xs text-gray-600">No se cargó: {r.hojasOmitidas.join(", ")}.</p>}
          {r.avisos.map((a) => <Mensaje key={a} tono="aviso">{a}</Mensaje>)}
          <Tabla columnas={["Hoja", "Material", "Color", "Stock", "Dato del", "Qué pasa"]}>
            {r.filas.map((f) => (
              <Fila key={`${f.hoja}-${f.fila}-${f.color ?? ""}-${f.material}`} borde={TONO[f.accion]}>
                <Celda etiqueta="Hoja">{f.hoja.toLowerCase()}</Celda>
                <Celda etiqueta="Material">{f.material}{f.detalle && <span className="block text-xs text-gray-500">{f.detalle}</span>}</Celda>
                <Celda etiqueta="Color">{f.color ?? "—"}</Celda>
                <Celda etiqueta="Stock">{`${num(f.antes)} → ${num(f.cantidad)} ${f.unidad}`}</Celda>
                <Celda etiqueta="Dato del">{f.fecha ? dia(f.fecha) : "—"}</Celda>
                <Celda etiqueta="Qué pasa"><Etiqueta tono={TONO[f.accion]}>{TEXTO[f.accion]}</Etiqueta></Celda>
              </Fila>
            ))}
          </Tabla>
          {!r.aplicado && archivo && (
            <div>
              <Boton variante="exito" disabled={ocupado || r.resumen.cambios === 0} onClick={() => void enviar(archivo, true)}>
                {`Cargar ${r.filas.length - r.resumen.sinCambio} ${r.filas.length - r.resumen.sinCambio === 1 ? "fila" : "filas"} al stock`}
              </Boton>
            </div>
          )}
        </div>
      )}
    </Tarjeta>
  );
}
