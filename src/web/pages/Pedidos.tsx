import { useState } from "react";
import { Link } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Celda, Etiqueta, Fila, Mensaje, Selector, Tabla, type Tono } from "../ui";
import { useCarga } from "../useApi";

export type EstadoPedido = "pedido" | "en_compra" | "recibido_parcial" | "recibido" | "anulado";
export type EstadoLinea = "pedida" | "comprada_parcial" | "comprada" | "recibida_parcial" | "recibida";
export interface PedidoFila { id: string; solicitante: string; proyectoId: string | null; proyecto: string | null; motivo: "stock" | "proyecto"; creadoEn: string; estado: EstadoPedido }

export const ETIQUETA_ESTADO_PEDIDO: Record<EstadoPedido, string> = { pedido: "Pedido", en_compra: "En compra", recibido_parcial: "Recibido parcial", recibido: "Recibido", anulado: "Cancelado" };
export const TONO_ESTADO_PEDIDO: Record<EstadoPedido, Tono> = { pedido: "neutro", en_compra: "info", recibido_parcial: "aviso", recibido: "ok", anulado: "error" };
export const ETIQUETA_ESTADO_LINEA: Record<EstadoLinea, string> = { pedida: "Pedida", comprada_parcial: "Comprada parcial", comprada: "Comprada", recibida_parcial: "Recibida parcial", recibida: "Recibida" };
export const TONO_ESTADO_LINEA: Record<EstadoLinea, Tono> = { pedida: "neutro", comprada_parcial: "aviso", comprada: "info", recibida_parcial: "aviso", recibida: "ok" };

const FILTROS = [{ valor: "", texto: "Todos" }, ...(Object.keys(ETIQUETA_ESTADO_PEDIDO) as EstadoPedido[]).map((e) => ({ valor: e, texto: ETIQUETA_ESTADO_PEDIDO[e] }))];

export function Pedidos() {
  const { usuario } = useSesion();
  const [estado, setEstado] = useState("");
  const carga = useCarga<PedidoFila[]>("/api/pedidos");
  const { error, cargando } = carga;
  const datos = carga.datos?.filter(p=>!estado || p.estado===estado);
  const puedeCrear = usuario ? puede(usuario.rol, "pedido.crear") : false;

  // Los pedidos de reposición no tienen proyecto: van juntos bajo «Stock», primero; después cada proyecto.
  const grupos = new Map<string, { titulo: string; filas: PedidoFila[] }>();
  for (const p of datos ?? []) {
    const clave = p.proyectoId ?? "stock";
    const g = grupos.get(clave) ?? { titulo: p.proyectoId ? p.proyecto ?? "Proyecto" : "Stock", filas: [] };
    g.filas.push(p);
    grupos.set(clave, g);
  }
  const ordenados = [...grupos.entries()].sort(([a, x], [b, y]) => (a === "stock" ? -1 : b === "stock" ? 1 : x.titulo.localeCompare(y.titulo, "es")));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Pedidos</h1>
        {puedeCrear && <Link to="/pedidos/nuevo" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Nuevo pedido</Link>}
      </div>
      <p className="text-sm text-gray-600">Los materiales que se piden para fabricar o para reponer el almacén, y cómo va cada uno.</p>
      {carga.datos && <div className="eo-proceso" role="group" aria-label="Etapas del pedido">
        {FILTROS.map(({valor,texto})=><button type="button" key={valor} aria-label={texto+" "+carga.datos!.filter(p=>!valor||p.estado===valor).length} aria-pressed={estado===valor} onClick={()=>setEstado(valor)}>
          <span>{texto}</span><strong>{carga.datos!.filter(p=>!valor||p.estado===valor).length}</strong>
        </button>)}
      </div>}
      <div className="sr-only focus-within:not-sr-only"><Selector etiqueta="Estado" id="estado" value={estado} onChange={(e) => setEstado(e.target.value)} opciones={FILTROS} /></div>
      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && datos.length === 0 && <p className="text-gray-700">{estado ? "No hay pedidos con ese estado" : "Todavía no hay pedidos"}</p>}
      {ordenados.map(([clave, g]) => (
        <section key={clave} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{g.titulo}</h2>
          <Tabla columnas={["Fecha", "Pedido por", "Estado", ""]}>
            {g.filas.map((p) => (
              <Fila key={p.id} borde={TONO_ESTADO_PEDIDO[p.estado]}>
                <Celda etiqueta="Fecha">{fechaCorta(p.creadoEn)}</Celda>
                <Celda etiqueta="Pedido por">{p.solicitante}</Celda>
                <Celda etiqueta="Estado"><Etiqueta tono={TONO_ESTADO_PEDIDO[p.estado]}>{ETIQUETA_ESTADO_PEDIDO[p.estado]}</Etiqueta></Celda>
                <Celda etiqueta=""><Link className="font-semibold text-blue-700 hover:underline" to={`/pedidos/${p.id}`}>Ver pedido</Link></Celda>
              </Fila>
            ))}
          </Tabla>
        </section>
      ))}
    </div>
  );
}
