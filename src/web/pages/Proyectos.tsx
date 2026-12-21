import { TableroProduccion } from "../componentes/TableroProduccion";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { ImportarOP } from "../componentes/ImportarOP";
import { ETIQUETA_NORMA, fechaCorta, produccionDe, textoDias, tonoEntrega } from "../formato";
import { useSesion } from "../sesion";
import { Boton, Campo, Celda, Fila, Mensaje, Selector, Tabla, Tarjeta } from "../ui";
import { Barra } from "./Proyecto";
import type { AvanceProyecto } from "./Proyecto";
import { mensajeDe, useCarga } from "../useApi";

export interface ProyectoFila {
  id: string; nombre: string; cliente: string; codigoOp: string | null; fechaDespacho: string | null;
  normaAplicable: "minedu_ebr" | "expediente"; estado: string;
}

interface ResumenFaltantes { materialesConFaltante: number; materialesSinDatoDeStock: number }

/** Una fila de la lista con su avance, entrega y estado de materiales (cada fila pide sus propios datos). */
function FilaProyecto({ p }: { p: ProyectoFila }) {
  const avance = useCarga<AvanceProyecto>(`/api/proyectos/${p.id}/avance`);
  const resumen = useCarga<ResumenFaltantes>(`/api/proyectos/${p.id}/resumen`);
  const g = avance.datos?.general;
  const prod = produccionDe(g ? g.porcentaje : null);
  const aprobados = g ? g.itemsContados : 0;
  const total = g ? g.itemsContados + g.itemsSinAprobar : 0;
  const dias = avance.datos?.tiempo.diasRestantes ?? null;
  const tonoFecha = tonoEntrega(dias);
  const materiales = !resumen.datos || aprobados === 0
    ? { texto: "—", tono: "neutro" as const }
    : resumen.datos.materialesConFaltante > 0 ? { texto: `Falta: ${resumen.datos.materialesConFaltante}`, tono: "error" as const }
    : resumen.datos.materialesSinDatoDeStock > 0 ? { texto: "Sin dato de stock", tono: "aviso" as const }
    : { texto: "Hay todo", tono: "ok" as const };
  return (
    <Fila borde={prod.tono}>
      <Celda etiqueta="OP">{p.codigoOp ?? "—"}</Celda>
      <Celda etiqueta="Proyecto"><Link className="font-semibold text-blue-700 hover:underline" to={`/proyectos/${p.id}`}>{p.nombre}</Link></Celda>
      <Celda etiqueta="Cliente">{p.cliente}</Celda>
      <Celda etiqueta="Entrega">
        <span className="flex flex-col">
          <span className={tonoFecha === "error" ? "font-semibold text-red-600" : tonoFecha === "aviso" ? "font-semibold text-amber-700" : ""}>{fechaCorta(p.fechaDespacho)}</span>
          {p.fechaDespacho && avance.datos && <span className="text-xs text-gray-500">{textoDias(dias)}</span>}
        </span>
      </Celda>
      <Celda etiqueta="Ítems aprobados">{g ? `${aprobados} de ${total}` : "…"}</Celda>
      <Celda etiqueta="Avance">{g && g.porcentaje !== null ? <Barra valor={g.porcentaje} /> : "—"}</Celda>
      <Celda etiqueta="Producción" tono={prod.tono}>{prod.texto}</Celda>
      <Celda etiqueta="Materiales" tono={materiales.tono}>{materiales.texto}</Celda>
    </Fila>
  );
}

export function Proyectos() {
  const { usuario } = useSesion();
  const navegar = useNavigate();
  const [tablero, mostrarTablero] = useState(false);
  const [archivados, setArchivados] = useState(false);
  const { datos, error, cargando, recargar } = useCarga<ProyectoFila[]>(archivados ? "/api/proyectos?estado=archivado" : "/api/proyectos");
  const [creando, setCreando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const editor = usuario ? puede(usuario.rol, "proyecto.crear") : false;

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement | HTMLSelectElement).value.trim();
    setErrorForm(null);
    try {
      await api("/api/proyectos", {
        method: "POST",
        body: JSON.stringify({
          nombre: leer("nombre"), cliente: leer("cliente"), codigoOp: leer("codigoOp") || undefined,
          normaAplicable: leer("norma"), fechaDespacho: leer("fecha") || undefined,
        }),
      });
      setCreando(false);
      recargar();
    } catch (err) {
      setErrorForm(mensajeDe(err));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Proyectos</h1>
        <div className="flex gap-2">
          <Boton variante="suave" onClick={() => setArchivados((v) => !v)}>{archivados ? "Ver activos" : "Ver archivados"}</Boton>
          {editor && !creando && !archivados && <Boton onClick={() => setCreando(true)}>Nuevo proyecto</Boton>}
        </div>
      </div>
      {!archivados && <div className="eo-selector" role="group" aria-label="Vista de producción">
        <button aria-pressed={!tablero} onClick={()=>mostrarTablero(false)}>Lista</button>
        <button aria-pressed={tablero} onClick={()=>mostrarTablero(true)}>Kanban</button>
      </div>}
      {archivados && <p className="text-sm text-gray-600">Estás viendo los proyectos archivados. Ábrelos para restaurarlos.</p>}

      {editor && !creando && !archivados && (
        <Tarjeta><ImportarOP alCrear={(id) => navegar(`/proyectos/${id}`)} /></Tarjeta>
      )}

      {creando && (
        <Tarjeta>
          <form onSubmit={crear} className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Nombre del proyecto" id="nombre" name="nombre" required />
            <Campo etiqueta="Cliente" id="cliente" name="cliente" required />
            <Campo etiqueta="Código de OP (opcional)" id="codigoOp" name="codigoOp" placeholder="Z0100-164" />
            <Selector etiqueta="Norma aplicable" id="norma" name="norma" opciones={[{ valor: "minedu_ebr", texto: ETIQUETA_NORMA.minedu_ebr }, { valor: "expediente", texto: ETIQUETA_NORMA.expediente }]} />
            <Campo etiqueta="Fecha de entrega" id="fecha" name="fecha" type="date" />
            {errorForm && <div className="sm:col-span-2"><Mensaje>{errorForm}</Mensaje></div>}
            <div className="flex gap-2 sm:col-span-2">
              <Boton type="submit">Crear proyecto</Boton>
              <Boton type="button" variante="suave" onClick={() => { setCreando(false); setErrorForm(null); }}>Cancelar</Boton>
            </div>
          </form>
        </Tarjeta>
      )}

      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && datos.length === 0 && (archivados ? <p className="text-gray-600">No hay proyectos archivados.</p> : <p className="text-gray-600">Todavía no hay proyectos.{editor ? " Crea el primero con «Nuevo proyecto»." : ""}</p>)}
      {datos && !cargando && tablero && !archivados && datos.length>0 && <TableroProduccion proyectos={datos}/>}
      {datos && datos.length > 0 && (!tablero || archivados) && (
        <Tabla columnas={["OP", "Proyecto", "Cliente", "Entrega", "Ítems aprobados", "Avance", "Producción", "Materiales"]}>
          {datos.map((p) => <FilaProyecto key={p.id} p={p} />)}
        </Tabla>
      )}
    </div>
  );
}
