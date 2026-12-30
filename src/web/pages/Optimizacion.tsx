import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { SubirArchivo } from "../componentes/SubirArchivo";
import { fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Boton, Campo, Celda, Dato, Etiqueta, Fila, Mensaje, Selector, Tabla, Tarjeta, Ubicacion, type Tono } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import type { AvanceProyecto, Necesidad } from "./Proyecto";
import type { ProyectoFila } from "./Proyectos";

interface DetalleOptimizado { areaPiezasM2: number; areaPlanchaM2: number; minimoTeorico: number; utilizacion: number; aviso: "ninguno" | "por_debajo_del_minimo" | "muy_ajustado" }
interface LineaOptimizacion {
  materialId: string; materialNombre: string; unidadCompra: string; color: string | null;
  estimado: number; optimizado: number | null; requerido: number; desactualizado: boolean;
  registradoPor: string | null; registradoEn: string | null;
  archivo: { id: string; tipo: string; nombre: string; url: string | null } | null;
  detalle: DetalleOptimizado | null;
}
interface MaterialDato { id: string; nombre: string }

const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);
function textoNecesidad(n: Necesidad): string {
  switch (n.estado) {
    case "hay": return "Hay stock";
    case "falta": return `Faltan ${numero(n.faltante ?? 0)}`;
    case "sin_dato_stock": return "Sin dato de stock";
    case "sin_calculo": return "Sin cálculo: falta el optimizado de Planta";
  }
}
const TEXTO_AVISO = {
  por_debajo_del_minimo: "Optimizado por debajo del mínimo teórico: revisa el cálculo",
  muy_ajustado: "Optimizado muy ajustado respecto al área de las piezas",
} as const;

/** La optimización de cada material, aparte del requerimiento y del mueble: cantidades, quién la registró, el chequeo de áreas y la imagen del resultado. */
export function Optimizacion() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const proyecto = useCarga<ProyectoFila>(`/api/proyectos/${id}`);
  const datos = useCarga<{ lineas: LineaOptimizacion[] }>(`/api/proyectos/${id}/optimizacion`);
  const materiales = useCarga<MaterialDato[]>("/api/materiales?vista=breve");
  const avance = useCarga<AvanceProyecto>(`/api/proyectos/${id}/avance`);
  const itemsConMateriales = (avance.datos?.items ?? []).filter((i) => i.aprobado && i.necesidades.length > 0);
  const [formulario, setFormulario] = useState<{ materialId: string; color: string } | null>(null);
  const [archivoId, setArchivoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const puedeOptimizar = usuario ? puede(usuario.rol, "optimizado.registrar") : false;
  const mats = [...(materiales.datos ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const lineas = datos.datos?.lineas ?? [];

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement | HTMLSelectElement).value.trim();
    const cantidad = Number(leer("cantidad"));
    setError(null);
    if (!Number.isFinite(cantidad) || cantidad <= 0) { setError("La cantidad optimizada debe ser mayor que 0"); return; }
    try {
      await api(`/api/proyectos/${id}/optimizado`, {
        method: "PUT",
        body: JSON.stringify({ materialId: leer("material"), color: leer("color") === "" ? null : leer("color"), cantidad, archivoId: archivoId ?? undefined }),
      });
      setFormulario(null); setArchivoId(null);
      datos.recargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  if (datos.error) return <div className="flex flex-col gap-3"><Mensaje>{datos.error}</Mensaje><Link className="underline" to={`/proyectos/${id}`}>← Proyecto</Link></div>;

  return (
    <div className="flex flex-col gap-4">
      <Ubicacion><Link to={`/proyectos/${id}`}>← {proyecto.datos?.nombre ?? "Proyecto"}</Link></Ubicacion>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Optimización de materiales</h1>
        <Link className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50" to={`/proyectos/${id}/requerimiento`}>Requerimiento de materiales</Link>
      </div>
      <p className="text-sm text-gray-600">Lo que Planta optimizó por material y color. Cuando hay un optimizado vigente, manda sobre la estimación en el requerimiento.</p>

      {datos.cargando && !datos.datos && <p className="text-gray-600">Cargando…</p>}
      {datos.datos && lineas.length === 0 && <p className="text-gray-600">Todavía no hay ítems aprobados: no hay materiales que optimizar.</p>}

      {lineas.map((l) => {
        const u = l.unidadCompra;
        const estado = l.optimizado === null ? "Sin optimizar" : l.desactualizado ? "Desactualizado" : "Vigente";
        const esImagen = l.archivo?.tipo.startsWith("image/") ?? false;
        return (
          <section key={`${l.materialId}-${l.color}`} className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm" aria-labelledby={`opt-${l.materialId}-${l.color ?? ""}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id={`opt-${l.materialId}-${l.color ?? ""}`} className="text-lg font-semibold">{`${l.materialNombre}${l.color ? ` · ${l.color}` : ""}`}</h2>
              <Etiqueta tono={l.optimizado === null ? "neutro" : l.desactualizado ? "aviso" : "ok"}>{estado}</Etiqueta>
            </div>
            <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
              <Dato etiqueta="Estimado">{`${numero(l.estimado)} ${u}`.trim()}</Dato>
              <Dato etiqueta="Optimizado">{l.optimizado === null ? "—" : `${numero(l.optimizado)} ${u}`.trim()}</Dato>
              <Dato etiqueta="Registrado por">{l.registradoPor ? `${l.registradoPor} · ${fechaCorta(l.registradoEn)}` : "—"}</Dato>
              {l.detalle && <Dato etiqueta="Mínimo teórico">{`${l.detalle.minimoTeorico} ${u}`.trim()}</Dato>}
              {l.detalle && <Dato etiqueta="Área de las piezas">{`${numero(l.detalle.areaPiezasM2)} m²`}</Dato>}
              {l.detalle && <Dato etiqueta="Área de una plancha">{`${numero(l.detalle.areaPlanchaM2)} m²`}</Dato>}
              {l.detalle && <Dato etiqueta="Utilización">{`${numero(l.detalle.utilizacion * 100)} %`}</Dato>}
            </div>
            {l.detalle && l.detalle.aviso !== "ninguno" && <p className="mt-3 text-sm font-medium text-amber-800">{`⚠ ${TEXTO_AVISO[l.detalle.aviso]}`}</p>}

            <div className="mt-4">
              {l.archivo && esImagen && l.archivo.url && <ImagenAmpliable src={l.archivo.url} alt={`Resultado de la optimización de ${l.materialNombre}`} className="max-h-72 rounded-md border border-gray-200 bg-white object-contain" />}
              {l.archivo && !esImagen && (l.archivo.url
                ? <a className="text-sm text-blue-700 hover:underline" href={l.archivo.url} target="_blank" rel="noreferrer">{`Ver el resultado de la optimización (${l.archivo.nombre})`}</a>
                : <p className="text-sm text-gray-600">{`Resultado: ${l.archivo.nombre} (todavía no se puede abrir)`}</p>)}
              {!l.archivo && <p className="text-sm text-gray-600">Sin archivo del resultado</p>}
            </div>

            {puedeOptimizar && (
              <div className="mt-3"><Boton variante="suave" onClick={() => { setFormulario({ materialId: l.materialId, color: l.color ?? "" }); setError(null); }}>Registrar optimizado</Boton></div>
            )}
          </section>
        );
      })}

      {itemsConMateriales.length > 0 && (
        <section aria-label="Materiales y accesorios por ítem" className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Materiales y accesorios por ítem</h2>
          {itemsConMateriales.map((it) => (
            <div key={it.itemId} className="flex flex-col gap-2">
              <Link className="font-semibold text-blue-700 hover:underline" to={`/proyectos/${id}/items/${it.itemId}`}>{it.descripcion}</Link>
              <Tabla columnas={["Foto", "Material", "Color", "Disponibilidad"]}>
                {it.necesidades.map((n) => {
                  const tono: Tono = n.estado === "hay" ? "ok" : n.estado === "falta" ? "error" : "aviso";
                  return (
                    <Fila key={`${n.materialId}-${n.color}`} borde={tono}>
                      <Celda etiqueta="Foto">
                        {n.imagenUrl
                          ? <ImagenAmpliable src={n.imagenUrl} alt={`Imagen de ${n.materialNombre}`} className="h-12 w-12 rounded-md border border-gray-200 object-cover" />
                          : <span className="grid h-12 w-12 place-items-center rounded-md border border-dashed border-gray-300 text-[10px] text-gray-500">Sin foto</span>}
                      </Celda>
                      <Celda etiqueta="Material"><span className="font-semibold">{n.materialNombre}</span></Celda>
                      <Celda etiqueta="Color">{n.color ?? "—"}</Celda>
                      <Celda etiqueta="Disponibilidad" tono={tono}>
                        <span className="flex flex-col items-center gap-1">
                          <span>{textoNecesidad(n)}</span>
                          {(n.estado === "hay" || n.estado === "falta") && n.stockDesactualizado && <span className="rounded-full bg-white/70 px-2 text-xs font-semibold text-amber-900">Desactualizado</span>}
                        </span>
                      </Celda>
                    </Fila>
                  );
                })}
              </Tabla>
            </div>
          ))}
          <p className="text-xs text-gray-600">El faltante es del proyecto completo: los ítems comparten el mismo stock.</p>
        </section>
      )}

      {puedeOptimizar && !formulario && datos.datos && <div><Boton variante="suave" onClick={() => setFormulario({ materialId: mats[0]?.id ?? "", color: "" })}>Registrar optimizado de otro material</Boton></div>}
      {puedeOptimizar && formulario && (
        <Tarjeta>
          <form key={`${formulario.materialId}-${formulario.color}`} onSubmit={guardar} className="grid gap-3 sm:grid-cols-3">
            <h2 className="text-lg font-semibold sm:col-span-3">Registrar el requerimiento optimizado</h2>
            <Selector etiqueta="Material" id="material" name="material" defaultValue={formulario.materialId} opciones={mats.map((m) => ({ valor: m.id, texto: m.nombre }))} />
            <Campo etiqueta="Color" id="color" name="color" defaultValue={formulario.color} placeholder="Vacío si no aplica" />
            <Campo etiqueta="Cantidad optimizada" id="cantidad" name="cantidad" type="number" min={0} step="any" required />
            <div className="sm:col-span-3"><SubirArchivo etiqueta="Resultado de la optimización (PDF o imagen, opcional)" tipos="plano" alSubir={async (a) => { setArchivoId(a); }} /></div>
            <p className="text-xs text-gray-600 sm:col-span-3">La cantidad va en la unidad de compra (planchas, barras…). Manda sobre la estimación mientras los ítems aprobados no cambien.</p>
            {error && <div className="sm:col-span-3"><Mensaje>{error}</Mensaje></div>}
            <div className="flex gap-2 sm:col-span-3">
              <Boton type="submit">Guardar optimizado</Boton>
              <Boton type="button" variante="suave" onClick={() => { setFormulario(null); setError(null); }}>Cancelar</Boton>
            </div>
          </form>
        </Tarjeta>
      )}
    </div>
  );
}
