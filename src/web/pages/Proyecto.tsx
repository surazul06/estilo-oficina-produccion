import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { CLAVES_COLOR } from "../../domain/tipos";
import { api } from "../api";
import { SubirArchivo } from "../componentes/SubirArchivo";
import { aInputFecha, ETIQUETA_ESTADO_ITEM, ETIQUETA_NORMA, fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Boton, Campo, Celda, Etiqueta, Fila, Mensaje, Selector, Tabla, Tarjeta } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import type { ProyectoFila } from "./Proyectos";

interface ItemFila { id: string; descripcion: string; cantidad: number; estado: keyof typeof ETIQUETA_ESTADO_ITEM; versionModeloId: string | null }
interface ProyectoDetalle extends ProyectoFila { items: ItemFila[] }
export interface Necesidad {
  materialId: string; materialNombre: string; tipo: string | null; color: string | null; imagenUrl: string | null;
  estado: "hay" | "falta" | "sin_dato_stock" | "sin_calculo"; faltante: number | null; stock: number | null; stockDesactualizado: boolean;
}
export interface AvanceItemDato {
  itemId: string; aprobado: boolean; porcentaje: number; modeloNombre: string | null; imagenUrl: string | null;
  areas: { area: "melamina" | "metal" | "tercero"; estado: "pendiente" | "en_proceso" | "terminado"; horasEstimadas: number | null }[];
  necesidades: Necesidad[];
}
export interface AvanceProyecto {
  general: { porcentaje: number | null; itemsContados: number; itemsSinAprobar: number };
  tiempo: { fechaEntrega: string | null; diasRestantes: number | null; horasRestantes: number | null; areasSinEstimar: number };
  items: AvanceItemDato[];
}
interface ModeloLista { id: string; codigo: string; nombre: string; versiones: { id: string; numero: number; estado: string }[] }

const COLORES: Record<(typeof CLAVES_COLOR)[number], string> = {
  melamina: "Color de la melamina", canto: "Color del canto", metal: "Color del metal", regaton: "Color de regatones", asiento: "Color del asiento",
};
const APROBADOS = ["aprobado_tecnico", "liberado"];

export function Barra({ valor }: { valor: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 w-20 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700" role="presentation"><span className="block h-full bg-emerald-600" style={{ width: `${valor}%` }} /></span>
      <span className="whitespace-nowrap">{valor} %</span>
    </span>
  );
}

function Indicador({ titulo, valor, detalle }: { titulo: string; valor: ReactNode; detalle?: ReactNode }) {
  return (
    <Tarjeta>
      <p className="text-sm text-stone-600 dark:text-stone-400">{titulo}</p>
      <p className="mt-1 text-2xl font-bold">{valor}</p>
      {detalle && <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{detalle}</p>}
    </Tarjeta>
  );
}

const textoDias = (d: number | null) => d === null ? "Sin fecha de entrega" : d > 0 ? `Quedan ${d} día${d === 1 ? "" : "s"}` : d === 0 ? "Es hoy" : `Vencida hace ${-d} día${d === -1 ? "" : "s"}`;

function resumenNecesidades(n: Necesidad[]): string {
  if (n.length === 0) return "—";
  const faltan = n.filter((x) => x.estado === "falta").length;
  const sinDato = n.filter((x) => x.estado === "sin_dato_stock").length;
  const sinCalculo = n.filter((x) => x.estado === "sin_calculo").length;
  const partes = [faltan && `Falta: ${faltan}`, sinDato && `Sin dato de stock: ${sinDato}`, sinCalculo && `Sin cálculo: ${sinCalculo}`].filter(Boolean);
  return partes.length ? partes.join(" · ") : "Hay todo";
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

  function recargar() { proyecto.recargar(); avance.recargar(); resumen.recargar(); }

  if (proyecto.error) return <div className="flex flex-col gap-3"><Mensaje>{proyecto.error}</Mensaje><Link className="underline" to="/proyectos">← Proyectos</Link></div>;
  if (!proyecto.datos) return <p className="text-stone-600">Cargando…</p>;
  const p = proyecto.datos;
  const a = avance.datos;
  const aprobados = p.items.filter((i) => APROBADOS.includes(i.estado)).length;
  const avanceDe = new Map((a?.items ?? []).map((i) => [i.itemId, i]));
  const versionesValidadas = (modelos.datos ?? []).flatMap((m) => {
    const v = [...m.versiones].filter((x) => x.estado === "validada").sort((x, y) => y.numero - x.numero)[0];
    return v ? [{ valor: v.id, texto: `${m.codigo} · ${m.nombre} (v${v.numero})` }] : [];
  });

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
      <Link className="text-sm underline" to="/proyectos">← Proyectos</Link>
      <div>
        <h1 className="text-2xl font-bold">{p.nombre}</h1>
        <p className="text-stone-600 dark:text-stone-400">{p.cliente}{p.codigoOp ? ` · OP ${p.codigoOp}` : ""} · Norma {ETIQUETA_NORMA[p.normaAplicable]}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Indicador titulo="Ítems aprobados" valor={`${aprobados} de ${p.items.length}`} detalle={p.items.length - aprobados > 0 ? `${p.items.length - aprobados} por aprobar` : "Todos aprobados"} />
        <Indicador titulo="Avance de fabricación"
          valor={a?.general.porcentaje != null ? `${a.general.porcentaje} %` : "—"}
          detalle={a ? (a.general.porcentaje === null ? "Sin ítems aprobados todavía" : `Sobre ${a.general.itemsContados} ítem(s) aprobado(s), ponderado por cantidad`) : "Calculando…"} />
        <Indicador titulo="Materiales con faltante"
          valor={resumen.datos ? resumen.datos.materialesConFaltante : "—"}
          detalle={resumen.datos ? (resumen.datos.materialesSinDatoDeStock > 0 ? `Sin dato de stock en ${resumen.datos.materialesSinDatoDeStock} material${resumen.datos.materialesSinDatoDeStock === 1 ? "" : "es"}` : "Con el stock al día") : undefined} />
        <Indicador titulo="Entrega" valor={fechaCorta(a?.tiempo.fechaEntrega ?? p.fechaDespacho)} detalle={a ? textoDias(a.tiempo.diasRestantes) : undefined} />
        <Indicador titulo="Horas restantes estimadas"
          valor={a ? (a.tiempo.horasRestantes === null ? "Sin estimar" : `${a.tiempo.horasRestantes} h`) : "—"}
          detalle={a && a.tiempo.areasSinEstimar > 0 ? `Solo lo estimado · ${a.tiempo.areasSinEstimar} área${a.tiempo.areasSinEstimar === 1 ? "" : "s"} sin estimar` : undefined} />
      </div>

      {puedeFecha && (
        <Tarjeta>
          <form onSubmit={guardarFecha} className="flex flex-wrap items-end gap-3">
            <Campo etiqueta="Fecha de entrega" id="fecha" name="fecha" type="date" defaultValue={aInputFecha(p.fechaDespacho)} />
            <Boton type="submit" variante="suave">Guardar fecha</Boton>
            <p className="text-xs text-stone-600 dark:text-stone-400">Es la fecha comprometida con el cliente; se escribe a mano.</p>
          </form>
          {errorFecha && <div className="mt-2"><Mensaje>{errorFecha}</Mensaje></div>}
        </Tarjeta>
      )}

      <div className="flex flex-wrap gap-2">
        <Link className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium dark:bg-stone-800 dark:border-stone-600" to={`/proyectos/${p.id}/requerimiento`}>Requerimiento de materiales</Link>
        <Link className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium dark:bg-stone-800 dark:border-stone-600" to={`/proyectos/${p.id}/trabajo`}>Trabajo por área</Link>
        {puedeCargar && !agregando && <Boton onClick={() => setAgregando(true)}>Agregar ítem</Boton>}
      </div>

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
        ? <p className="text-stone-600">Este proyecto todavía no tiene ítems.</p>
        : (
          <Tabla columnas={["Foto", "Ítem", "Cantidad", "Estado", "Avance", "Materiales y accesorios"]}>
            {p.items.map((i) => {
              const d = avanceDe.get(i.id);
              return (
                <Fila key={i.id}>
                  <Celda etiqueta="Foto">
                    {d?.imagenUrl
                      ? <img src={d.imagenUrl} alt={`Foto de ${d.modeloNombre ?? i.descripcion}`} className="h-12 w-12 rounded-lg border border-stone-200 object-cover dark:border-stone-700" />
                      : <span className="grid h-12 w-12 place-items-center rounded-lg border border-dashed border-stone-300 text-[10px] text-stone-500 dark:border-stone-600">Sin foto</span>}
                  </Celda>
                  <Celda etiqueta="Ítem"><Link className="font-medium text-amber-800 underline dark:text-amber-300" to={`/proyectos/${p.id}/items/${i.id}`}>{i.descripcion}</Link></Celda>
                  <Celda etiqueta="Cantidad">{i.cantidad}</Celda>
                  <Celda etiqueta="Estado"><Etiqueta tono={i.estado === "observado" ? "error" : i.estado === "por_revisar" ? "neutro" : "ok"}>{ETIQUETA_ESTADO_ITEM[i.estado]}</Etiqueta></Celda>
                  <Celda etiqueta="Avance">{d?.aprobado ? <Barra valor={d.porcentaje} /> : "—"}</Celda>
                  <Celda etiqueta="Materiales y accesorios">{d?.aprobado ? resumenNecesidades(d.necesidades) : "—"}</Celda>
                </Fila>
              );
            })}
          </Tabla>
        )}
    </div>
  );
}
