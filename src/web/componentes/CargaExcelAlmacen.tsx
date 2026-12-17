import { useState, type ChangeEvent } from "react";
import { api } from "../api";
import type { FilaExcel } from "../../domain/excel-almacen";
import { Celda, Etiqueta, Fila, Mensaje, Tabla, Tarjeta, type Tono } from "../ui";
import { mensajeDe } from "../useApi";

interface Respuesta {
  aplicado: boolean; avisos: string[]; hojasOmitidas: string[]; filas: FilaExcel[];
  resumen: { materialesNuevos: number; actualiza: number; sinCambio: number; cambios: number };
}
const TONO: Record<FilaExcel["accion"], Tono> = { crea: "ok", actualiza: "info", sin_cambio: "neutro" };
const TEXTO: Record<FilaExcel["accion"], string> = { crea: "Nuevo", actualiza: "Actualizado", sin_cambio: "Sin cambio" };
const num = (n: number | null) => (n === null ? "—" : new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n));
const dia = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" });

/** Sube el Excel oficial de Almacén (.xlsx): se carga solo al elegir el archivo (sin confirmar) y luego muestra qué quedó. */
export function CargaExcelAlmacen({ alAplicar }: { alAplicar: () => void }) {
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(f: File) {
    setOcupado(true); setError(null);
    try {
      const r = await api<Respuesta>("/api/stock/excel?aplicar=1", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: await f.arrayBuffer() });
      setRespuesta(r);
      if (r.aplicado) alAplicar();
    } catch (err) { setError(mensajeDe(err)); setRespuesta(null); } finally { setOcupado(false); }
  }
  function elegido(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setRespuesta(null);
    void enviar(f);
  }

  const r = respuesta;
  return (
    <Tarjeta className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Cargar el Excel de Almacén</h2>
      <p className="text-sm text-gray-600">
        Sube el archivo que lleva el encargado de almacén (.xlsx, con las hojas de accesorios, insumos, vidrios y perfiles). Se carga <strong>al elegir el archivo</strong>: se toma el <strong>último día con datos</strong> de cada ítem como stock actual,
        se crean los materiales que no existan y la cantidad <strong>reemplaza</strong> la que hay. Las herramientas no se cargan. Al terminar verás qué quedó.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="excel-almacen" className="text-sm font-medium text-gray-700">Archivo Excel (.xlsx)</label>
        <input id="excel-almacen" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={elegido} disabled={ocupado} className="text-sm" />
      </div>
      {ocupado && !r && <p className="text-sm text-gray-600">Cargando el archivo…</p>}
      {error && <Mensaje>{error}</Mensaje>}
      {r && (
        <div className="flex flex-col gap-3">
          <p role="status" className="text-sm">
            {`Listo, el stock quedó cargado. ${r.resumen.materialesNuevos} materiales nuevos · ${r.resumen.actualiza} stocks actualizados · ${r.resumen.sinCambio} sin cambio`}
          </p>
          {r.hojasOmitidas.length > 0 && <p className="text-xs text-gray-600">No se cargó: {r.hojasOmitidas.join(", ")}.</p>}
          {r.avisos.map((a) => <Mensaje key={a} tono="aviso">{a}</Mensaje>)}
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-blue-700">{`Ver el detalle (${r.filas.length - r.resumen.sinCambio} cambios)`}</summary>
            <div className="mt-2">
              <Tabla columnas={["Hoja", "Material", "Color", "Stock", "Dato del", "Qué pasó"]}>
                {r.filas.filter((f) => f.accion !== "sin_cambio").map((f) => (
                  <Fila key={`${f.hoja}-${f.fila}-${f.color ?? ""}-${f.material}`} borde={TONO[f.accion]}>
                    <Celda etiqueta="Hoja">{f.hoja.toLowerCase()}</Celda>
                    <Celda etiqueta="Material">{f.material}{f.detalle && <span className="block text-xs text-gray-500">{f.detalle}</span>}</Celda>
                    <Celda etiqueta="Color">{f.color ?? "—"}</Celda>
                    <Celda etiqueta="Stock">{`${num(f.antes)} → ${num(f.cantidad)} ${f.unidad}`}</Celda>
                    <Celda etiqueta="Dato del">{f.fecha ? dia(f.fecha) : "—"}</Celda>
                    <Celda etiqueta="Qué pasó"><Etiqueta tono={TONO[f.accion]}>{TEXTO[f.accion]}</Etiqueta></Celda>
                  </Fila>
                ))}
              </Tabla>
            </div>
          </details>
        </div>
      )}
    </Tarjeta>
  );
}
