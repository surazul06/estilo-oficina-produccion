import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { transicionPermitida } from "../../domain/estados";
import { CLAVES_COLOR, type EstadoItem } from "../../domain/tipos";
import { api } from "../api";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { EstacionesArea } from "../componentes/EstacionesArea";
import { VisorPlano } from "../componentes/VisorPlano";
import { SubirArchivo } from "../componentes/SubirArchivo";
import { ETIQUETA_AREA, ETIQUETA_ESTADO_AVANCE, ETIQUETA_ESTADO_ITEM, fechaCorta, TONO_AVANCE, TONO_ESTADO_ITEM } from "../formato";
import { useSesion } from "../sesion";
import { Boton, Campo, Celda, Dato, EstadoGrande, Etiqueta, Fila, Mensaje, rellenoDe, Selector, Tabla, Tarjeta, Ubicacion, type Tono } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import { Barra, type AvanceProyecto, type Necesidad } from "./Proyecto";
import type { ProyectoFila } from "./Proyectos";

interface ItemDato {
  id: string; proyectoId: string; descripcion: string; cantidad: number; estado: EstadoItem; revision: number;
  versionModeloId: string | null; versionCongeladaId: string | null; colores: Record<string, string>;
  archivoFuenteId: string | null; paginaFuente: number | null;
}
interface PiezaDato { id: string; nombre: string; area: "melamina" | "metal" | "tercero"; materialId: string | null; cantidadPorUnidad: number; largoMm: number | null; anchoMm: number | null }
interface AccesorioDato { id: string; materialId: string; cantidadPorUnidad: number; area: string }
interface VersionDato { id: string; numero: number; modeloId?: string; piezas: PiezaDato[]; accesorios: AccesorioDato[]; planoUrl: string | null; planoTipo: string | null }
interface ListaDespachos {
  despachos: { id: string; cantidad: number; documento: string | null; nota: string | null; fecha: string; anulado: boolean }[];
  resumen: { despachadas: number; pendientes: number; estado: "sin_despachar" | "parcial" | "completo"; listas: number | null };
}
interface Historial {
  cambios: { id: string; desde: EstadoItem; hacia: EstadoItem; motivo: string | null; creadoEn: string }[];
  revisiones: { id: string; numeroRevision: number; resultado: string; observaciones: string; puntosMarcados: string[]; creadoEn: string }[];
}
interface ChecklistDato { version: number | null; puntos: { clave: string; texto: string }[] }
interface ModeloLista { id: string; codigo: string; nombre: string; versiones: { id: string; numero: number; estado: string }[] }
interface MaterialMin { id: string; nombre: string }

const ETIQUETA_COLOR = { melamina: "Melamina", canto: "Canto", metal: "Metal", regaton: "Regatón", asiento: "Asiento", respaldo: "Respaldo" } as const;
const CAMPO_COLOR: Record<(typeof CLAVES_COLOR)[number], string> = {
  melamina: "Color de la melamina", canto: "Color del canto", metal: "Color del metal", regaton: "Color de regatones", asiento: "Color del asiento", respaldo: "Color del respaldo",
};
const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);

interface Accion { hacia: EstadoItem; etiqueta: string; pideTexto: boolean }
/** Botones de revisión que el rol puede usar según el estado del ítem (la regla sale de la máquina de estados). */
function accionesPara(estado: EstadoItem, rol: Parameters<typeof transicionPermitida>[2]): Accion[] {
  const candidatas: Accion[] = estado === "por_revisar" ? [
    { hacia: "aprobado_tecnico", etiqueta: "Aprobar", pideTexto: false },
    { hacia: "observado", etiqueta: "Observar", pideTexto: true },
  ] : estado === "observado" ? [
    { hacia: "por_revisar", etiqueta: "Enviar a revisión", pideTexto: false },
  ] : estado === "aprobado_tecnico" ? [
    { hacia: "liberado", etiqueta: "Liberar a Planta", pideTexto: false },
    { hacia: "observado", etiqueta: "Observar", pideTexto: true },
    { hacia: "por_revisar", etiqueta: "Volver a revisión", pideTexto: true },
  ] : [
    { hacia: "aprobado_tecnico", etiqueta: "Quitar liberación", pideTexto: true },
    { hacia: "observado", etiqueta: "Observar", pideTexto: true },
    { hacia: "por_revisar", etiqueta: "Volver a revisión", pideTexto: true },
  ];
  return candidatas.filter((a) => transicionPermitida(estado, a.hacia, rol));
}

function textoNecesidad(n: Necesidad): string {
  switch (n.estado) {
    case "hay": return "Hay stock";
    case "falta": return `Faltan ${numero(n.faltante ?? 0)}`;
    case "sin_dato_stock": return "Sin dato de stock";
    case "sin_calculo": return "Sin cálculo: falta el optimizado de Planta";
  }
}

export function Item() {
  const { id, itemId } = useParams();
  // Un QR de etiqueta trae la pieza y la versión del despiece con que se imprimió.
  const [consulta] = useSearchParams();
  const piezaDeEtiqueta = consulta.get("pieza");
  const versionDeEtiqueta = consulta.get("version");
  const { usuario } = useSesion();
  const item = useCarga<ItemDato>(`/api/items/${itemId}`);
  const proyecto = useCarga<ProyectoFila>(`/api/proyectos/${id}`);
  const avance = useCarga<AvanceProyecto>(`/api/proyectos/${id}/avance`);
  const historial = useCarga<Historial>(`/api/items/${itemId}/historial`);
  const despachos = useCarga<ListaDespachos>(`/api/items/${itemId}/despachos`);
  const [errorDespacho, setErrorDespacho] = useState<string | null>(null);
  const checklist = useCarga<ChecklistDato>(proyecto.datos ? `/api/checklists/${proyecto.datos.normaAplicable}` : null);
  const versionId = item.datos ? item.datos.versionCongeladaId ?? item.datos.versionModeloId : null;
  const version = useCarga<VersionDato>(versionId ? `/api/versiones/${versionId}` : null);
  const archivoFuente = useCarga<{ url: string; tipo: string; nombre: string }>(item.datos?.archivoFuenteId ? `/api/archivos/${item.datos.archivoFuenteId}/url` : null);
  const materiales = useCarga<MaterialMin[]>("/api/materiales");
  const modelos = useCarga<ModeloLista[]>("/api/modelos");

  const [pendiente, setPendiente] = useState<Accion | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [errorAvance, setErrorAvance] = useState<string | null>(null);
  const [errorDatos, setErrorDatos] = useState<string | null>(null);
  const rol = usuario?.rol;

  function recargarTodo() { item.recargar(); historial.recargar(); avance.recargar(); version.recargar(); despachos.recargar(); }

  if (item.error) return <div className="flex flex-col gap-3"><Mensaje>{item.error}</Mensaje><Link className="underline" to={`/proyectos/${id}`}>← Proyecto</Link></div>;
  if (!item.datos || !rol) return <p className="text-gray-600">Cargando…</p>;
  const it = item.datos;
  if (it.proyectoId !== id) {
    return <div className="flex flex-col gap-3"><Mensaje>Este ítem no pertenece a este proyecto.</Mensaje><Link className="underline" to={`/proyectos/${it.proyectoId}/items/${it.id}`}>Abrir el ítem en su proyecto</Link></div>;
  }
  const d = avance.datos?.items.find((x) => x.itemId === it.id);
  const nombreMaterial = (mid: string | null) => (mid ? materiales.datos?.find((m) => m.id === mid)?.nombre ?? "—" : "—");
  const acciones = accionesPara(it.estado, rol);
  const revisaChecklist = (rol === "diseno" || rol === "admin") && it.estado === "por_revisar";
  const puntos = checklist.datos?.puntos ?? [];
  const checklistCompleto = puntos.length === 0 || puntos.every((p) => marcados.has(p.clave));
  const puedeEditarDatos = puede(rol, "item.cargar") && (it.estado === "por_revisar" || it.estado === "observado");
  const puedeAvance = puede(rol, "avance.registrar");
  const puedeDespachar = puede(rol, "despacho.registrar");
  // Solo se despacha lo que Planta ya terminó (sin áreas de producción, solo cuenta lo que falta por despachar).
  const resumenDesp = despachos.datos?.resumen;
  const disponiblesParaDespachar = resumenDesp ? Math.max(0, Math.min(resumenDesp.pendientes, resumenDesp.listas === null ? resumenDesp.pendientes : resumenDesp.listas - resumenDesp.despachadas)) : 0;
  const ultimaRevision = historial.datos?.revisiones.at(-1);
  const versionesValidadas = (modelos.datos ?? []).flatMap((m) => {
    const v = [...m.versiones].filter((x) => x.estado === "validada").sort((a, b) => b.numero - a.numero)[0];
    return v ? [{ valor: v.id, texto: `${m.codigo} · ${m.nombre} (v${v.numero})` }] : [];
  });

  async function transicionar(hacia: EstadoItem, texto: string, conChecklist: boolean) {
    setError(null);
    try {
      await api(`/api/items/${it.id}/transicion`, {
        method: "POST",
        body: JSON.stringify({
          hacia,
          // Observar un ítem por revisar no pide motivo aparte: las observaciones son el registro.
          motivo: hacia === "observado" && it.estado === "por_revisar" ? undefined : texto.trim() || undefined,
          observaciones: hacia === "observado" ? texto.trim() || undefined : undefined,
          puntosMarcados: conChecklist ? [...marcados] : [],
        }),
      });
      setPendiente(null); setMarcados(new Set());
      recargarTodo();
    } catch (e) {
      setError(mensajeDe(e));
    }
  }

  function clic(a: Accion) {
    if (a.pideTexto) { setPendiente(a); setError(null); } else void transicionar(a.hacia, "", a.hacia === "aprobado_tecnico" && revisaChecklist);
  }

  function confirmar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pendiente) return;
    void transicionar(pendiente.hacia, (e.currentTarget.elements.namedItem("texto") as HTMLTextAreaElement).value, false);
  }

  async function registrarDespacho(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget;
    const leer = (n: string) => (formulario.elements.namedItem(n) as HTMLInputElement).value.trim();
    setErrorDespacho(null);
    try {
      await api(`/api/items/${it.id}/despachos`, {
        method: "POST",
        body: JSON.stringify({ cantidad: Number(leer("cantidad")), documento: leer("documento") || undefined, nota: leer("nota") || undefined }),
      });
      formulario.reset();
      despachos.recargar(); avance.recargar();
    } catch (err) {
      setErrorDespacho(mensajeDe(err));
    }
  }

  async function anularDespacho(despachoId: string) {
    setErrorDespacho(null);
    try {
      await api(`/api/despachos/${despachoId}`, { method: "DELETE" });
      despachos.recargar(); avance.recargar();
    } catch (err) {
      setErrorDespacho(mensajeDe(err));
    }
  }

  async function marcarEstacion(area: string, estacion: string, terminadas: number) {
    setErrorAvance(null);
    try {
      await api(`/api/items/${it.id}/avance/${area}/${estacion}`, { method: "PUT", body: JSON.stringify({ terminadas }) });
      avance.recargar();
    } catch (err) {
      setErrorAvance(mensajeDe(err));
      throw err; // para que el control de unidades también vuelva a lo guardado
    }
  }

  async function marcarArea(area: string, cambios: { terminadas?: number; horasEstimadas?: number | null }) {
    setErrorAvance(null);
    try {
      await api(`/api/items/${it.id}/avance/${area}`, { method: "PUT", body: JSON.stringify(cambios) });
      avance.recargar();
    } catch (e) {
      setErrorAvance(mensajeDe(e));
    }
  }

  async function guardarDatos(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement | HTMLSelectElement).value.trim();
    const colores = Object.fromEntries(CLAVES_COLOR.map((c) => [c, leer(`color-${c}`)]).filter(([, v]) => v !== ""));
    setErrorDatos(null);
    try {
      await api(`/api/items/${it.id}`, { method: "PATCH", body: JSON.stringify({ cantidad: Number(leer("cantidad")), versionModeloId: leer("modelo") || undefined, colores }) });
      recargarTodo();
    } catch (err) {
      setErrorDatos(mensajeDe(err));
    }
  }

  // Si el ítem trae su ficha como imagen (sacada de la OP), se muestra esa; si no, el PDF o plano de la versión.
  const fichaUrl = d?.fichaUrl ?? null;
  // Un PDF adjunto puede ser la OP entera (varias páginas de varios muebles): solo se incrusta si se indicó la página de este ítem.
  // Una imagen adjunta es una sola hoja y sí se muestra.
  const fuentePdf = archivoFuente.datos?.tipo === "application/pdf";
  const usaPaginaDeLaOp = !fichaUrl && archivoFuente.datos !== undefined && (it.paginaFuente !== null || !fuentePdf);
  const planoUrl = fichaUrl ?? (usaPaginaDeLaOp ? archivoFuente.datos!.url : null) ?? version.datos?.planoUrl ?? null;
  const planoTipo = fichaUrl ? "image/jpeg" : usaPaginaDeLaOp ? archivoFuente.datos!.tipo : version.datos?.planoTipo ?? null;
  const planoNombre = fichaUrl ? "(ficha técnica del ítem)" : usaPaginaDeLaOp ? archivoFuente.datos!.nombre : version.datos?.planoUrl ? "de la versión" : null;
  const faltaFicha = !fichaUrl && !usaPaginaDeLaOp && !version.datos?.planoUrl && fuentePdf;

  return (
    <div className="flex flex-col gap-4">
      <Ubicacion><Link to={`/proyectos/${id}`}>← Proyecto</Link></Ubicacion>
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 p-5">
          <div className="flex items-center gap-4">
            {d?.imagenUrl && <ImagenAmpliable src={d.imagenUrl} alt={`Foto de ${d.modeloNombre ?? it.descripcion}`} className="h-16 w-24 rounded-md border border-gray-200 bg-white object-contain" />}
            <div>
              <p className="text-sm text-gray-500">Ítem del proyecto</p>
              <h1 className="text-2xl font-bold text-gray-900">{it.descripcion}</h1>
              {d?.aviso && <p className="mt-1 text-sm font-medium text-amber-800">{`⚠ ${d.aviso}`}</p>}
              {versionDeEtiqueta && it.versionCongeladaId && versionDeEtiqueta !== it.versionCongeladaId && (
                <p className="mt-1 text-sm font-medium text-red-700" role="alert">⚠ Esta etiqueta es de una versión anterior del despiece: no la uses para cortar; reimprime las etiquetas.</p>
              )}
            </div>
          </div>
          <EstadoGrande tono={TONO_ESTADO_ITEM[it.estado]}>{ETIQUETA_ESTADO_ITEM[it.estado]}</EstadoGrande>
        </div>
        <section aria-label="Datos del ítem" className="grid gap-x-8 gap-y-4 border-t border-gray-200 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Dato etiqueta="Cantidad">{it.cantidad}</Dato>
          <Dato etiqueta="Modelo">{version.datos ? `${d?.modeloNombre ?? "—"} (v${version.datos.numero})` : "Sin modelo enlazado todavía"}</Dato>
          <Dato etiqueta="Revisión">{it.revision}</Dato>
          {Object.entries(it.colores).map(([clave, valor]) => <Dato key={clave} etiqueta={ETIQUETA_COLOR[clave as keyof typeof ETIQUETA_COLOR] ?? clave}>{valor}</Dato>)}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Plano" className="lg:sticky lg:top-20 lg:self-start">
          <VisorPlano url={planoUrl} tipo={planoTipo} nombre={planoNombre} pagina={it.paginaFuente} />
          {faltaFicha && <p className="mt-2 text-sm text-gray-700">Este ítem todavía no tiene su ficha. En el proyecto, usa «Cargar fichas desde la OP» para asignar la hoja de cada mueble.</p>}
          {puede(rol, "item.cargar") && (
            <div className="mt-3">
              <SubirArchivo etiqueta="Foto o ficha del ítem" tipos="imagen" id="foto-item"
                alSubir={async (archivoId) => { await api(`/api/items/${it.id}/ficha`, { method: "PUT", body: JSON.stringify({ archivoId }) }); recargarTodo(); }} />
            </div>
          )}
          {fuentePdf && <a className="mt-2 inline-block text-sm text-blue-700 hover:underline" href={archivoFuente.datos?.url} target="_blank" rel="noreferrer">Ver la OP completa (PDF)</a>}
        </section>

        <div className="flex flex-col gap-4">
          {acciones.length > 0 && (
            <Tarjeta>
              <h2 className="mb-2 text-lg font-semibold">Acciones</h2>
              <div className="flex flex-wrap gap-2">
                {acciones.map((a) => (
                  <Boton key={a.etiqueta} variante={a.etiqueta === "Aprobar" ? "exito" : a.etiqueta === "Liberar a Planta" ? "primario" : "suave"}
                    disabled={a.hacia === "aprobado_tecnico" && revisaChecklist && (!checklist.datos || !checklistCompleto)} onClick={() => clic(a)}>{a.etiqueta}</Boton>
                ))}
              </div>
              {revisaChecklist && !checklistCompleto && <p className="mt-2 text-sm text-gray-600">Marca todos los puntos del checklist para poder aprobar.</p>}
              {pendiente && (
                <form onSubmit={confirmar} className="mt-3 flex flex-col gap-2">
                  <label htmlFor="texto" className="text-sm font-medium">Observaciones o motivo</label>
                  <textarea id="texto" name="texto" rows={3} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-base" />
                  <div className="flex gap-2">
                    <Boton type="submit">Confirmar</Boton>
                    <Boton type="button" variante="suave" onClick={() => { setPendiente(null); setError(null); }}>Cancelar</Boton>
                  </div>
                </form>
              )}
              {error && <div className="mt-2"><Mensaje>{error}</Mensaje></div>}
            </Tarjeta>
          )}

          {(revisaChecklist || ultimaRevision) && (
            <Tarjeta>
              <h2 className="mb-2 text-lg font-semibold">Checklist de la norma</h2>
              {puntos.length === 0
                ? <p className="text-sm text-gray-600">No hay checklist cargado para esta norma</p>
                : revisaChecklist
                  ? (
                    <ul className="flex flex-col gap-2">
                      {puntos.map((p) => (
                        <li key={p.clave}>
                          <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={marcados.has(p.clave)}
                              onChange={(e) => setMarcados((s) => { const n = new Set(s); if (e.target.checked) n.add(p.clave); else n.delete(p.clave); return n; })} />
                            {p.texto}
                          </label>
                        </li>
                      ))}
                    </ul>
                  )
                  : (
                    <ul className="flex flex-col gap-1 text-sm">
                      {puntos.map((p) => <li key={p.clave}>{`${ultimaRevision?.puntosMarcados.includes(p.clave) ? "✓" : "○"} ${p.texto}`}</li>)}
                    </ul>
                  )}
            </Tarjeta>
          )}

          {puedeEditarDatos && (
            <Tarjeta>
              <h2 className="mb-2 text-lg font-semibold">Datos del ítem</h2>
              <form onSubmit={guardarDatos} className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Cantidad" id="cantidad" name="cantidad" type="number" min={1} step={1} defaultValue={it.cantidad} required />
                <Selector etiqueta="Modelo" id="modelo" name="modelo" defaultValue={it.versionModeloId ?? ""} opciones={[{ valor: "", texto: "Sin modelo todavía" }, ...versionesValidadas]} />
                {CLAVES_COLOR.map((c) => <Campo key={c} etiqueta={CAMPO_COLOR[c]} id={`color-${c}`} name={`color-${c}`} defaultValue={it.colores[c] ?? ""} />)}
                {errorDatos && <div className="sm:col-span-2"><Mensaje>{errorDatos}</Mensaje></div>}
                <div className="sm:col-span-2"><Boton type="submit">Guardar cambios</Boton></div>
              </form>
            </Tarjeta>
          )}

          {d?.aprobado && (
            <Tarjeta>
              <h2 className="mb-2 text-lg font-semibold">Avance de fabricación</h2>
              <div className="mb-3"><Barra valor={d.porcentaje} /></div>
              <ul className="flex flex-col gap-3">
                {d.areas.map((a) => (
                  <li key={a.area} className="flex flex-col gap-1 border-t border-gray-100 pt-2 first:border-0 first:pt-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="w-20 font-medium">{ETIQUETA_AREA[a.area]}</span>
                    </div>
                    <EstacionesArea nombre={ETIQUETA_AREA[a.area]} estaciones={a.estaciones} cantidad={a.cantidad} puedeCambiar={puedeAvance}
                      alCambiar={(estacion, n) => marcarEstacion(a.area, estacion, n)} alMarcarTodo={() => void marcarArea(a.area, { terminadas: a.cantidad })} />
                    <p className="text-sm text-gray-600">{`Horas estimadas: ${a.horasEstimadas === null ? "sin estimar" : `${numero(a.horasEstimadas)} h`}`}</p>
                    {puedeAvance && (
                      <form key={`${a.area}-${a.horasEstimadas}`} className="flex items-end gap-2" onSubmit={(e) => {
                        e.preventDefault();
                        const v = (e.currentTarget.elements.namedItem("horas") as HTMLInputElement).value.trim();
                        void marcarArea(a.area, { horasEstimadas: v === "" ? null : Number(v) });
                      }}>
                        <Campo etiqueta={`Horas estimadas de ${a.area}`} id={`horas-${a.area}`} name="horas" type="number" min={0} step="any" defaultValue={a.horasEstimadas ?? ""} className="w-28" />
                        <Boton type="submit" variante="suave" aria-label={`Guardar horas de ${a.area}`}>Guardar</Boton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
              {errorAvance && <div className="mt-2"><Mensaje>{errorAvance}</Mensaje></div>}
            </Tarjeta>
          )}

          {d?.aprobado && despachos.datos && (
            <Tarjeta>
              <h2 className="mb-1 text-lg font-semibold">Despachos</h2>
              <p className="mb-3 text-base font-semibold">{`${despachos.datos.resumen.despachadas} de ${it.cantidad} despachadas`}</p>
              {despachos.datos.despachos.length > 0 && (
                <ul className="mb-3 flex flex-col divide-y divide-gray-100 text-sm">
                  {despachos.datos.despachos.map((x) => (
                    <li key={x.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${x.anulado ? "text-gray-500 line-through" : ""}`}>
                      <span className="flex flex-col">
                        <span className="font-medium">{`${x.cantidad} u. · ${fechaCorta(x.fecha)}`}</span>
                        {x.documento && <span>{x.documento}</span>}
                        {x.nota && <span className="text-gray-600">{x.nota}</span>}
                      </span>
                      {x.anulado
                        ? <Etiqueta tono="neutro">Anulado</Etiqueta>
                        : puedeDespachar && <Boton variante="suave" aria-label={`Anular despacho de ${x.cantidad} unidades`} onClick={() => void anularDespacho(x.id)}>Anular</Boton>}
                    </li>
                  ))}
                </ul>
              )}
              {puedeDespachar && despachos.datos.resumen.pendientes > 0 && disponiblesParaDespachar === 0 && (
                <p className="text-sm text-gray-700">Planta todavía no terminó más unidades: no hay nada nuevo que despachar.</p>
              )}
              {puedeDespachar && disponiblesParaDespachar > 0 && (
                <form onSubmit={registrarDespacho} className="grid gap-3 sm:grid-cols-3">
                  <Campo etiqueta="Unidades a despachar" id="despacho-cantidad" name="cantidad" type="number" min={1} max={disponiblesParaDespachar} step={1} required />
                  <Campo etiqueta="Guía de remisión (opcional)" id="despacho-documento" name="documento" />
                  <Campo etiqueta="Nota (opcional)" id="despacho-nota" name="nota" />
                  <div className="sm:col-span-3"><Boton type="submit">Registrar despacho</Boton></div>
                </form>
              )}
              {errorDespacho && <div className="mt-2"><Mensaje>{errorDespacho}</Mensaje></div>}
            </Tarjeta>
          )}

          {d?.aprobado && d.necesidades.length > 0 && (
            <section className="flex flex-col gap-2" aria-label="Materiales y accesorios">
              <h2 className="text-lg font-semibold">Materiales y accesorios</h2>
              <Tabla columnas={["Foto", "Material", "Color", "Disponibilidad"]}>
                {d.necesidades.map((n) => {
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
              <p className="text-xs text-gray-600">El faltante es del proyecto completo: los ítems comparten el mismo stock.</p>
            </section>
          )}

          {version.datos && (
            <Tarjeta>
              <h2 className="mb-2 text-lg font-semibold">Despiece</h2>
              <Tabla columnas={["Pieza", "Área", "Material", "Por unidad", `Del lote (×${it.cantidad})`, "Medidas"]}>
                {version.datos.piezas.map((p) => (
                  <Fila key={p.id}>
                    <Celda etiqueta="Pieza">{p.nombre}{piezaDeEtiqueta === p.nombre && <strong className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-xs text-amber-900">← pieza de la etiqueta</strong>}</Celda>
                    <Celda etiqueta="Área">{ETIQUETA_AREA[p.area]}</Celda>
                    <Celda etiqueta="Material">{nombreMaterial(p.materialId)}</Celda>
                    <Celda etiqueta="Por unidad">{p.cantidadPorUnidad}</Celda>
                    <Celda etiqueta="Del lote">{p.cantidadPorUnidad * it.cantidad}</Celda>
                    <Celda etiqueta="Medidas">{p.largoMm && p.anchoMm ? `${p.largoMm}×${p.anchoMm} mm` : "—"}</Celda>
                  </Fila>
                ))}
              </Tabla>
              {version.datos.accesorios.length > 0 && (
                <ul className="mt-3 flex flex-col gap-1 text-sm" aria-label="Accesorios">
                  {version.datos.accesorios.map((a) => <li key={a.id}>{`Accesorio: ${nombreMaterial(a.materialId)} · ${numero(a.cantidadPorUnidad)} por unidad · ${numero(a.cantidadPorUnidad * it.cantidad)} del lote`}</li>)}
                </ul>
              )}
            </Tarjeta>
          )}

          {historial.datos && (historial.datos.cambios.length > 0 || historial.datos.revisiones.length > 0) && (
            <Tarjeta>
              <h2 className="mb-2 text-lg font-semibold">Historial</h2>
              <ul className="flex flex-col gap-2 text-sm">
                {historial.datos.cambios.map((c) => (
                  <li key={c.id}>
                    <p>{`${ETIQUETA_ESTADO_ITEM[c.desde]} → ${ETIQUETA_ESTADO_ITEM[c.hacia]}`}</p>
                    <p className="text-gray-600">{fechaCorta(c.creadoEn)}{c.motivo ? ` · Motivo: ${c.motivo}` : ""}</p>
                  </li>
                ))}
                {historial.datos.revisiones.map((r) => (
                  <li key={r.id} className="text-gray-700">{`Revisión ${r.numeroRevision} (${r.resultado}): ${r.observaciones || "sin observaciones"}`}</li>
                ))}
              </ul>
            </Tarjeta>
          )}
        </div>
      </div>
    </div>
  );
}
