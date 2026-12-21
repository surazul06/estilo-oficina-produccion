import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { fechaCorta, produccionDe, textoDias } from "../formato";
import { normalizarTexto } from "../../domain/texto";
import type { ProyectoFila } from "../pages/Proyectos";
import type { AvanceProyecto } from "../pages/Proyecto";

const etapas = ["Sin aprobar", "No iniciado", "En proceso", "Terminado"];
type Lectura = Record<string, AvanceProyecto | "error">;

export function TableroProduccion({ proyectos }: { proyectos: ProyectoFila[] }) {
  const [datos, guardar] = useState<Lectura>({});
  const [busqueda, buscar] = useState("");
  const [filtro, filtrar] = useState("");
  const [intento, recargar] = useState(0);
  useEffect(() => {
    const cancelacion = new AbortController();
    const cola = [...proyectos];
    guardar({});
    async function cargar() {
      while (!cancelacion.signal.aborted) {
        const p = cola.shift();
        if (!p) return;
        const avance = await api<AvanceProyecto>("/api/proyectos/" + p.id + "/avance", {signal: cancelacion.signal}).catch(() => "error" as const);
        if (!cancelacion.signal.aborted) guardar(prev => ({...prev, [p.id]: avance}));
      }
    }
    for (let i = 0; i < 4; i++) void cargar();
    return () => cancelacion.abort();
  }, [proyectos, intento]);

  const visibles = proyectos.filter(p => normalizarTexto([p.codigoOp,p.nombre,p.cliente].join(" ")).includes(normalizarTexto(busqueda)))
    .sort((a,b) => (a.fechaDespacho || "9999").localeCompare(b.fechaDespacho || "9999"));
  const fallos = visibles.filter(p => datos[p.id] === "error");
  const faltan = visibles.filter(p => !datos[p.id]).length;
  return <div className="eo-tablero">
    <div className="eo-filtros">
      <input type="search" aria-label="Buscar proyecto, cliente u OP" placeholder="Proyecto, cliente u OP" value={busqueda} onChange={e=>buscar(e.target.value)}/>
      <select aria-label="Etapa de producción" value={filtro} onChange={e=>filtrar(e.target.value)}>
        <option value="">Todas las etapas</option>
        {etapas.map(t=><option key={t}>{t}</option>)}
      </select>
      <button type="button" onClick={()=>recargar(n=>n+1)}>Actualizar avance</button>
    </div>
    <p className="eo-nota" role="status">{faltan ? "Consultando avances…" : !visibles.length ? "Sin proyectos para esta búsqueda." : "Las etapas reflejan el avance de los ítems aprobados. Abre un proyecto para registrar trabajo."}</p>
    {!!fallos.length && <p role="alert">Sin avance disponible · {fallos.map(p=>p.nombre).join(", ")}. Vuelve a actualizar.</p>}
    <div className="eo-columnas" data-filtrado={!!filtro}>
      {etapas.map((etapa,i)=>{
        if (filtro && filtro!==etapa) return null;
        const filas = visibles.flatMap(p=>{
          const a=datos[p.id];
          return a && a!=="error" && produccionDe(a.general.porcentaje).texto===etapa ? [{p,a}] : [];
        });
        return <section aria-label={etapa} key={etapa} data-col={i}>
          <h2>{etapa}<b>{filas.length}</b></h2>
          {filas.map(({p,a})=><Link key={p.id} to={"/proyectos/"+p.id}>
            <small>{p.codigoOp || "Sin OP"} · {p.cliente}</small><strong>{p.nombre}</strong>
            {a.general.porcentaje!==null && <><progress aria-label="Avance de producción" max={100} value={a.general.porcentaje}/><b>{a.general.porcentaje} %</b></>}
            {a.general.itemsSinAprobar>0 && <span>{a.general.itemsSinAprobar} sin aprobar</span>}
            <small data-vencido={!a.despacho.completo && (a.tiempo.diasRestantes??0)<0}>{a.despacho.completo?"Despachado":p.fechaDespacho?fechaCorta(p.fechaDespacho)+" · "+textoDias(a.tiempo.diasRestantes):"Sin fecha"}</small>
          </Link>)}
          {!filas.length && !faltan && <p className="eo-nota">Sin proyectos</p>}
        </section>
      })}
    </div>
  </div>;
}
