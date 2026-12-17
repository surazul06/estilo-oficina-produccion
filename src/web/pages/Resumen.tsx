import { Link } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { Celda, Etiqueta, Fila, Mensaje, Tabla, Tarjeta } from "../ui";
import { useSesion } from "../sesion";
import { useCarga } from "../useApi";
import { ETIQUETA_ESTADO_PEDIDO, TONO_ESTADO_PEDIDO, type EstadoPedido } from "./Pedidos";

interface Resumen {
  pedidosPorEstado: Record<EstadoPedido, number>;
  pagos: { pendienteTotal: number; comprasPorPagar: number; lista: { compraId: string; pedidoId: string; proveedor: string; destino: string; total: number; pagado: number; pendiente: number; sinComprobante: boolean }[] };
  comprobantes: { porControlar: number; enRevision: number; controlados: number; comprasSinComprobante: number };
  porProyecto: { proyectoId: string | null; nombre: string; compras: number; comprado: number; pagado: number }[];
  totales: { comprado: number; pagado: number };
}
const soles = (n: number) => `S/ ${n.toFixed(2)}`;

function Cifra({ titulo, valor, nota }: { titulo: string; valor: string | number; nota?: string }) {
  return <Tarjeta className="flex flex-col gap-1"><p className="text-sm text-gray-600">{titulo}</p><p className="text-2xl font-bold">{valor}</p>{nota && <p className="text-xs text-gray-500">{nota}</p>}</Tarjeta>;
}

/** Vista general de Compras para el administrador. */
export function ResumenCompras() {
  const { usuario } = useSesion();
  const permitido = usuario ? puede(usuario.rol, "resumen.ver") : false;
  const { datos: r, error, cargando } = useCarga<Resumen>(permitido ? "/api/resumen-compras" : null);
  if (usuario && !permitido) return <Mensaje>Esta vista es para el administrador</Mensaje>;
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">Vista general de Compras</h1>
      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !r && <p className="text-gray-600">Cargando…</p>}
      {r && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Cifra titulo="Comprado (con IGV)" valor={soles(r.totales.comprado)} />
            <Cifra titulo="Pagado" valor={soles(r.totales.pagado)} />
            <Cifra titulo="Por pagar" valor={soles(r.pagos.pendienteTotal)} nota={`${r.pagos.comprasPorPagar} compra${r.pagos.comprasPorPagar === 1 ? "" : "s"}`} />
            <Cifra titulo="Facturas por controlar" valor={r.comprobantes.porControlar} nota={`${r.comprobantes.enRevision} en revisión · ${r.comprobantes.comprasSinComprobante} compras sin comprobante`} />
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Pedidos por estado</h2>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(ETIQUETA_ESTADO_PEDIDO) as EstadoPedido[]).map((e) => (
                <Etiqueta key={e} tono={TONO_ESTADO_PEDIDO[e]}>{ETIQUETA_ESTADO_PEDIDO[e]}: {r.pedidosPorEstado[e] ?? 0}</Etiqueta>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Compras por proyecto</h2>
            {r.porProyecto.length === 0 ? <p className="text-gray-700">Todavía no hay compras</p> : (
              <Tabla columnas={["Proyecto", "Compras", "Comprado", "Pagado"]}>
                {r.porProyecto.map((g) => (
                  <Fila key={g.proyectoId ?? "stock"} borde="neutro">
                    <Celda etiqueta="Proyecto">{g.proyectoId ? <Link className="text-blue-700 hover:underline" to={`/proyectos/${g.proyectoId}`}>{g.nombre}</Link> : g.nombre}</Celda>
                    <Celda etiqueta="Compras">{g.compras}</Celda>
                    <Celda etiqueta="Comprado">{soles(g.comprado)}</Celda>
                    <Celda etiqueta="Pagado">{soles(g.pagado)}</Celda>
                  </Fila>
                ))}
              </Tabla>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Pagos pendientes</h2>
            {r.pagos.lista.length === 0 ? <p className="text-gray-700">No hay pagos pendientes</p> : (
              <Tabla columnas={["Proveedor", "Para", "Total", "Pagado", "Falta", ""]}>
                {r.pagos.lista.map((x) => (
                  <Fila key={x.compraId} borde={x.sinComprobante ? "aviso" : "neutro"}>
                    <Celda etiqueta="Proveedor">{x.proveedor}{x.sinComprobante && <> <Etiqueta tono="aviso">Sin comprobante</Etiqueta></>}</Celda>
                    <Celda etiqueta="Para">{x.destino}</Celda>
                    <Celda etiqueta="Total">{soles(x.total)}</Celda>
                    <Celda etiqueta="Pagado">{soles(x.pagado)}</Celda>
                    <Celda etiqueta="Falta">{soles(x.pendiente)}</Celda>
                    <Celda etiqueta=""><Link className="font-semibold text-blue-700 hover:underline" to={`/pedidos/${x.pedidoId}`}>Ver pedido</Link></Celda>
                  </Fila>
                ))}
              </Tabla>
            )}
          </section>
        </>
      )}
    </div>
  );
}
