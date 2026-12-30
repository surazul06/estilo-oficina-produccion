import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { CLAVES_COLOR } from "../../domain/tipos";
import { api } from "../api";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { nombreDeTipo, resumenPorTipo, textoResumenPorTipo, type TipoMueble } from "../../domain/tipo-mueble";
import { CargarFichas } from "../componentes/CargarFichas";
import { SubirArchivo } from "../componentes/SubirArchivo";
import { aInputFecha, ETIQUETA_AREA, ETIQUETA_ESTADO_ITEM, ETIQUETA_NORMA, fechaCorta, produccionDe, textoDias, TONO_ESTADO_ITEM, tonoEntrega } from "../formato";
import { useSesion } from "../sesion";
import { Boton, Campo, Celda, Dato, EstadoGrande, Etiqueta, Fila, Mensaje, Selector, Tabla, Tarjeta, Ubicacion, type Tono } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import type { ProyectoFila } from "./Proyectos";

interface ItemFila { id: string; descripcion: string; cantidad: number; estado: keyof typeof ETIQUETA_ESTADO_ITEM; versionModeloId: string | null; fichaArchivoId: string | null }
interface ProyectoDetalle extends ProyectoFila { items: ItemFila[] }
export interface Necesidad {
  materialId: string; materialNombre: string; tipo: string | null; color: string | null; imagenUrl: string | null;
  estado: "hay" | "falta" | "sin_dato_stock" | "sin_calculo"; estimado: number | null; faltante: number | null; stock: number | null; stockDesactualizado: boolean;
}
export interface AvanceItemDato {
  itemId: string; descripcion: string; cantidad: number; despachadas: number; aprobado: boolean; porcentaje: number; modeloNombre: string | null; imagenUrl: string | null; fichaUrl: string | null;
  areas: { area: "melamina" | "metal" | "tercero"; estado: "pendiente" | "en_proceso" | "terminado"; terminadas: number; equivalente: number; cantidad: number; horasEstimadas: number | null; estaciones: { estacion: string; terminadas: number }[] }[];
  tipo: TipoMueble; areasModelo: ("melamina" | "metal" | "tercero")[]; aviso: string | null; modeloEquivocado: boolean;
  necesidades: Necesidad[];
}
export interface AvanceProyecto {
  despacho: { unidades: number; despachadas: number; completo: boolean };
  general: { porcentaje: number | null; itemsContados: number; itemsSinAprobar: number };
  tiempo: { fechaEntrega: string | null; diasRestantes: number | null; horasRestantes: number | null; areasSinEstimar: number };
  items: AvanceItemDato[];
}
/** Lo que devuelve el avance pedido con `materiales=no`. */
export type AvanceSinMateriales = Omit<AvanceProyecto, "items"> & { items: Omit<AvanceItemDato, "necesidades">[] };
interface ModeloLista { id: string; codigo: string; nombre: string; versiones: { id: string; numero: number; estado: string }[] }

const COLORES: Record<(typeof CLAVES_COLOR)[number], string> = {
  melamina: "Color de la melamina", canto: "Color del canto", metal: "Color del metal", regaton: "Color de regatones", asiento: "Color del asiento", respaldo: "Color del respaldo",
};
const APROBADOS = ["aprobado_tecnico", "liberado"];
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function Barra({ valor }: { valor: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 w-24 overflow-hidden rounded-full bg-gray-200" role="presentation"><span className="block h-full rounded-full bg-emerald-600" style={{ width: `${valor}%` }} /></span>
      <span className="whitespace-nowrap font-medium">{valor} %</span>
    </span>
  );
}

function Indicador({ titulo, valor, detalle, tono }: { titulo: string; valor: ReactNode; detalle?: ReactNode; tono?: Tono }) {
  const barra = tono ? { ok: "border-t-emerald-600", aviso: "border-t-amber-400", error: "border-t-red-600", neutro: "border-t-gray-300", info: "border-t-blue-500" }[tono] : "border-t-gray-200";
  return (
    <div className={`rounded-lg border border-gray-200 border-t-4 bg-white p-4 shadow-sm ${barra}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{titulo}</p>
      <p className="mt-1 text-2xl font-bold text-gray-900">{valor}</p>
      {detalle && <p className="mt-1 text-sm text-gray-600">{detalle}</p>}
    </div>
  );
}

function resumenNecesidades(n: Necesidad[]): { texto: string; tono: Tono } {
  if (n.length === 0) return { texto: "—", tono: "neutro" };
  const faltan = n.filter((x) => x.estado === "falta").length;
  const sinDato = n.filter((x) => x.estado === "sin_dato_stock").length;
  const sinCalculo = n.filter((x) => x.estado === "sin_calculo").length;
  const partes = [faltan && `Falta: ${faltan}`, sinDato && `Sin dato de stock: ${sinDato}`, sinCalculo && `Sin cálculo: ${sinCalculo}`].filter(Boolean);
  return { texto: partes.length ? partes.join(" · ") : "Hay todo", tono: faltan ? "error" : partes.length ? "aviso" : "ok" };
}

export function Proyecto() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const proyecto = useCarga<ProyectoDetalle>(`/api/proyectos/${id}`);
  const avance = useCarga<AvanceProyecto>(`/api/proyectos/${id}/avance`);
  const modelos = useCarga<ModeloLista[]>("/api/modelos");
  const resumen = useCarga<{ materialesConFaltante: number; materialesSinDatoDeStock: number }>(`/api/proyectos/${id}/resumen`);
  const [agregando, setAgregando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [errorFecha, setErrorFecha] = useState<string | null>(null);
  const [archivoFuente, setArchivoFuente] = useState<string | null>(null);
  const rol = usuario?.rol;
  const puedeCargar = rol ? puede(rol, "item.cargar") : false;
  const puedeFecha = rol ? puede(rol, "proyecto.fecha") : false;
  const puedeArchivar = rol ? puede(rol, "proyecto.archivar") : false;
  const [confirmandoArchivar, setConfirmandoArchivar] = useState(false);
  const puedeEliminar = rol ? puede(rol, "proyecto.eliminar") : false;
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false);
  const [nombreEscrito, setNombreEscrito] = useState("");
  const irA = useNavigate();
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

  function recargar() { proyecto.recargar(); avance.recargar(); resumen.recargar(); }

  if (proyecto.error) return <div className="flex flex-col gap-3"><Mensaje>{proyecto.error}</Mensaje><Link className="underline" to="/proyectos">← Proyectos</Link></div>;
  if (!proyecto.datos) return <p className="text-gray-600">Cargando…</p>;
  const p = proyecto.datos;
  const a = avance.datos;
  const aprobados = p.items.filter((i) => APROBADOS.includes(i.estado)).length;
  const dias = a?.tiempo.diasRestantes ?? null;
  const estadoGeneral = produccionDe(a ? a.general.porcentaje : null);
  const avanceDe = new Map((a?.items ?? []).map((i) => [i.itemId, i]));
  const versionesValidadas = (modelos.datos ?? []).flatMap((m) => {
    const v = [...m.versiones].filter((x) => x.estado === "validada").sort((x, y) => y.numero - x.numero)[0];
    return v ? [{ valor: v.id, texto: `${m.codigo} · ${m.nombre} (v${v.numero})` }] : [];
  });

  async function cambiarArchivo(accion: "archivar" | "restaurar") {
    setErrorArchivo(null);
    try {
      await api(`/api/proyectos/${p.id}/${accion}`, { method: "POST" });
      setConfirmandoArchivar(false);
      recargar();
    } catch (err) {
      setErrorArchivo(mensajeDe(err));
    }
  }

  async function eliminar() {
    setErrorArchivo(null);
    try {
      await api(`/api/proyectos/${p.id}`, { method: "DELETE", body: JSON.stringify({ confirmar: nombreEscrito }) });
      irA("/proyectos");
    } catch (err) {
      setErrorArchivo(mensajeDe(err));
    }
  }

  async function guardarFecha(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valor = (e.currentTarget.elements.namedItem("fecha") as HTMLInputElement).value;
    setErrorFecha(null);
    try {
      await api(`/api/proyectos/${p.id}`, { method: "PATCH", body: JSON.stringify({ fechaDespacho: valor === "" ? null : valor }) });
      recargar();
    } catch (err) {
      setErrorFecha(mensajeDe(err));
    }
  }

  async function guardarItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement | HTMLSelectElement).value.trim();
    const colores = Object.fromEntries(CLAVES_COLOR.map((c) => [c, leer(`color-${c}`)]).filter(([, v]) => v !== ""));
    setErrorForm(null);
    try {
      await api(`/api/proyectos/${p.id}/items`, {
        method: "POST",
        body: JSON.stringify({
          descripcion: leer("descripcion"), cantidad: Number(leer("cantidad")), versionModeloId: leer("modelo") || undefined, colores,
          archivoFuenteId: archivoFuente ?? undefined, paginaFuente: leer("pagina") ? Number(leer("pagina")) : undefined,
        }),
      });
      setAgregando(false); setArchivoFuente(null);
      recargar();
    } catch (err) {
      setErrorForm(mensajeDe(err));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Ubicacion><Link to="/proyectos">← Proyectos</Link></Ubicacion>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 p-5">
          <div>
            <p className="text-sm text-gray-500">Proyecto{p.codigoOp ? ` · OP ${p.codigoOp}` : ""}</p>
            <h1 className="text-2xl font-bold text-gray-900">{p.nombre}</h1>
          </div>
          <EstadoGrande tono={estadoGeneral.tono}>{estadoGeneral.texto}</EstadoGrande>
        </div>
        <div className="grid gap-x-8 gap-y-4 border-t border-gray-200 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Dato etiqueta="Cliente">{p.cliente}</Dato>
          <Dato etiqueta="Norma aplicable">{ETIQUETA_NORMA[p.normaAplicable]}</Dato>
          <Dato etiqueta="Fecha de entrega"><span className={tonoEntrega(dias) === "error" ? "text-red-600" : ""}>{fechaCorta(a?.tiempo.fechaEntrega ?? p.fechaDespacho)}</span></Dato>
          <Dato etiqueta="Ítems">{`${p.items.length} (${p.items.reduce((s, i) => s + i.cantidad, 0)} unidades)`}</Dato>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Indicador titulo="Ítems aprobados" tono={aprobados === p.items.length && p.items.length > 0 ? "ok" : "aviso"}
          valor={`${aprobados} de ${p.items.length}`} detalle={p.items.length - aprobados > 0 ? `${p.items.length - aprobados} por aprobar` : "Todos aprobados"} />
        <Indicador titulo="Avance de fabricación" tono={estadoGeneral.tono}
          valor={a?.general.porcentaje != null ? `${a.general.porcentaje} %` : "—"}
          detalle={a ? (a.general.porcentaje === null ? "Sin ítems aprobados todavía" : `Sobre ${a.general.itemsContados} ítem(s) aprobado(s), ponderado por cantidad`) : "Calculando…"} />
        <Indicador titulo="Materiales con faltante" tono={!resumen.datos ? undefined : resumen.datos.materialesConFaltante > 0 ? "error" : resumen.datos.materialesSinDatoDeStock > 0 ? "aviso" : "ok"}
          valor={resumen.datos ? resumen.datos.materialesConFaltante : "—"}
          detalle={resumen.datos ? (resumen.datos.materialesSinDatoDeStock > 0 ? `Sin dato de stock en ${resumen.datos.materialesSinDatoDeStock} material${resumen.datos.materialesSinDatoDeStock === 1 ? "" : "es"}` : "Con el stock al día") : undefined} />
        <Indicador titulo="Entrega" tono={tonoEntrega(dias) ?? "neutro"} valor={fechaCorta(a?.tiempo.fechaEntrega ?? p.fechaDespacho)} detalle={a ? textoDias(a.tiempo.diasRestantes) : undefined} />
        <Indicador titulo="Despacho" tono={!a ? undefined : a.despacho.completo ? "ok" : a.despacho.despachadas > 0 ? "aviso" : "neutro"}
          valor={a ? (a.despacho.completo ? "Entregado" : `${a.despacho.despachadas} de ${a.despacho.unidades} unidades`) : "—"}
          detalle={a ? (a.despacho.completo ? "Salieron todas las unidades" : a.despacho.despachadas === 0 ? "Todavía no sale nada" : `Faltan ${a.despacho.unidades - a.despacho.despachadas} por despachar`) : undefined} />
        <Indicador titulo="Horas restantes estimadas"
          valor={a ? (a.tiempo.horasRestantes === null ? "Sin estimar" : `${a.tiempo.horasRestantes} h`) : "—"}
          detalle={a && a.tiempo.areasSinEstimar > 0 ? `Solo lo estimado · ${a.tiempo.areasSinEstimar} área${a.tiempo.areasSinEstimar === 1 ? "" : "s"} sin estimar` : undefined} />
      </div>

      {a && a.items.length > 0 && (
        <p className="text-sm text-gray-700"><span className="font-semibold">Por tipo de mueble:</span> {textoResumenPorTipo(resumenPorTipo(a.items.map((i) => ({ tipo: i.tipo, cantidad: i.cantidad }))))}</p>
      )}

      {puedeFecha && (
        <Tarjeta>
          <form onSubmit={guardarFecha} className="flex flex-wrap items-end gap-3">
            <Campo etiqueta="Fecha de entrega" id="fecha" name="fecha" type="date" defaultValue={aInputFecha(p.fechaDespacho)} />
            <Boton type="submit" variante="suave">Guardar fecha</Boton>
            <p className="text-xs text-gray-600">Es la fecha comprometida con el cliente; se escribe a mano.</p>
          </form>
          {errorFecha && <div className="mt-2"><Mensaje>{errorFecha}</Mensaje></div>}
        </Tarjeta>
      )}

      {p.estado === "archivado" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <p className="font-medium text-amber-900">Este proyecto está archivado: no aparece en la lista principal, pero no se perdió nada.</p>
          {puedeArchivar && <Boton variante="suave" onClick={() => cambiarArchivo("restaurar")}>Restaurar proyecto</Boton>}
        </div>
      )}
      {errorArchivo && <Mensaje>{errorArchivo}</Mensaje>}

      <div className="flex flex-wrap gap-2">
        <Link className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50" to={`/proyectos/${p.id}/requerimiento`}>Requerimiento de materiales</Link>
        <Link className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50" to={`/proyectos/${p.id}/optimizacion`}>Optimización de materiales</Link>
        <Link className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50" to={`/proyectos/${p.id}/trabajo`}>Trabajo por área</Link>
        <Link className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50" to={`/proyectos/${p.id}/etiquetas`}>Etiquetas de piezas</Link>
        {puedeCargar && !agregando && <Boton onClick={() => setAgregando(true)}>Agregar ítem</Boton>}
        {puedeArchivar && p.estado !== "archivado" && !confirmandoArchivar && <Boton variante="suave" onClick={() => setConfirmandoArchivar(true)}>Archivar proyecto</Boton>}
        {puedeEliminar && !confirmandoEliminar && <Boton variante="suave" onClick={() => setConfirmandoEliminar(true)}>Eliminar proyecto</Boton>}
      </div>
      {confirmandoEliminar && (
        <Tarjeta>
          <p className="font-medium">¿Eliminar este proyecto para siempre? Se borran sus ítems, avance, despachos, revisiones, optimizados y archivos. No se puede deshacer; si solo quieres sacarlo de la lista, archívalo. Podrás volver a cargarlo desde cero.</p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <Campo id="nombre-eliminar" etiqueta={`Escribe el nombre del proyecto para confirmar: ${p.nombre}`} defaultValue="" onInput={(e) => setNombreEscrito(e.currentTarget.value)} autoComplete="off" />
            <Boton variante="peligro" disabled={nombreEscrito.trim() !== p.nombre} onClick={eliminar}>Sí, eliminar para siempre</Boton>
            <Boton variante="suave" onClick={() => { setConfirmandoEliminar(false); setNombreEscrito(""); }}>Cancelar</Boton>
          </div>
        </Tarjeta>
      )}
      {confirmandoArchivar && (
        <Tarjeta>
          <p className="font-medium">¿Archivar este proyecto? Dejará de verse en la lista principal. Se podrá restaurar cuando quieras desde «Ver archivados».</p>
          <div className="mt-3 flex gap-2">
            <Boton variante="peligro" onClick={() => cambiarArchivo("archivar")}>Sí, archivar</Boton>
            <Boton variante="suave" onClick={() => setConfirmandoArchivar(false)}>Cancelar</Boton>
          </div>
        </Tarjeta>
      )}

      {puedeCargar && !agregando && <CargarFichas items={p.items} alTerminar={recargar} />}

      {agregando && (
        <Tarjeta>
          <form onSubmit={guardarItem} className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Descripción del ítem" id="descripcion" name="descripcion" required />
            <Campo etiqueta="Cantidad" id="cantidad" name="cantidad" type="number" min={1} step={1} required />
            <Selector etiqueta="Modelo" id="modelo" name="modelo" opciones={[{ valor: "", texto: "Sin modelo todavía (se enlaza después)" }, ...versionesValidadas]} />
            <Campo etiqueta="Página del plano (opcional)" id="pagina" name="pagina" type="number" min={1} step={1} />
            {CLAVES_COLOR.map((c) => <Campo key={c} etiqueta={COLORES[c]} id={`color-${c}`} name={`color-${c}`} placeholder="Opcional" />)}
            <div className="sm:col-span-2">
              <SubirArchivo etiqueta="Plano o ficha del ítem (PDF o imagen)" tipos="plano" alSubir={async (archivoId) => { setArchivoFuente(archivoId); }} />
            </div>
            {errorForm && <div className="sm:col-span-2"><Mensaje>{errorForm}</Mensaje></div>}
            <div className="flex gap-2 sm:col-span-2">
              <Boton type="submit">Guardar ítem</Boton>
              <Boton type="button" variante="suave" onClick={() => { setAgregando(false); setErrorForm(null); }}>Cancelar</Boton>
            </div>
          </form>
        </Tarjeta>
      )}

      {p.items.length === 0
        ? <p className="text-gray-600">Este proyecto todavía no tiene ítems.</p>
        : (
          <Tabla columnas={["Foto", "Ítem", "Cantidad", "Tipo y áreas", "Estado", "Avance", "Producción", "Despacho", "Materiales y accesorios"]}>
            {p.items.map((i) => {
              const d = avanceDe.get(i.id);
              const prod = produccionDe(d?.aprobado ? d.porcentaje : null);
              const mats = d?.aprobado ? resumenNecesidades(d.necesidades) : { texto: "—", tono: "neutro" as Tono };
              return (
                <Fila key={i.id} borde={TONO_ESTADO_ITEM[i.estado]}>
                  <Celda etiqueta="Foto">
                    {d?.imagenUrl
                      ? <ImagenAmpliable src={d.imagenUrl} alt={`Foto de ${d.modeloNombre ?? i.descripcion}`} className="h-12 w-16 rounded-md border border-gray-200 bg-white object-contain" />
                      : <span className="grid h-12 w-12 place-items-center rounded-md border border-dashed border-gray-300 text-[10px] text-gray-500">Sin foto</span>}
                  </Celda>
                  <Celda etiqueta="Ítem">
                    <Link className="font-semibold text-blue-700 hover:underline" to={`/proyectos/${p.id}/items/${i.id}`}>{i.descripcion}</Link>
                    {d?.aviso && <p className="mt-1 text-xs font-medium text-amber-800">{`⚠ ${d.aviso}`}</p>}
                  </Celda>
                  <Celda etiqueta="Cantidad">{i.cantidad}</Celda>
                  <Celda etiqueta="Tipo y áreas">
                    {d ? (
                      <span className="flex flex-col gap-1">
                        <span className="font-medium">{mayuscula(nombreDeTipo(d.tipo, 1))}</span>
                        <span className="flex flex-wrap gap-1">
                          {d.areasModelo.length === 0
                            ? <Etiqueta tono="neutro">Sin modelo</Etiqueta>
                            : d.areasModelo.map((ar) => <Etiqueta key={ar} tono={ar === "melamina" ? "info" : ar === "metal" ? "neutro" : "aviso"}>{ETIQUETA_AREA[ar]}</Etiqueta>)}
                        </span>
                      </span>
                    ) : "…"}
                  </Celda>
                  <Celda etiqueta="Estado" tono={TONO_ESTADO_ITEM[i.estado]}>{ETIQUETA_ESTADO_ITEM[i.estado]}</Celda>
                  <Celda etiqueta="Avance">{d?.aprobado ? <Barra valor={d.porcentaje} /> : "—"}</Celda>
                  <Celda etiqueta="Producción" tono={prod.tono}>{prod.texto}</Celda>
                  <Celda etiqueta="Despacho" tono={!d ? undefined : d.despachadas >= i.cantidad ? "ok" : d.despachadas > 0 ? "aviso" : "neutro"}>{d ? `${d.despachadas}/${i.cantidad}` : "…"}</Celda>
                  <Celda etiqueta="Materiales y accesorios" tono={mats.tono}>{mats.texto}</Celda>
                </Fila>
              );
            })}
          </Tabla>
        )}
    </div>
  );
}
