import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { puede, puedeVerPrecios } from "../../domain/permisos";
import { api } from "../api";
import { fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Boton, Campo, Dato, Etiqueta, EstadoGrande, Mensaje, Tarjeta, Ubicacion } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import { ETIQUETA_ESTADO_LINEA, ETIQUETA_ESTADO_PEDIDO, TONO_ESTADO_LINEA, TONO_ESTADO_PEDIDO, type EstadoLinea, type EstadoPedido } from "./Pedidos";

interface CompraDato { id: string; proveedor: string; cantidad: number; precioUnitario: number; incluyeIgv: boolean; fecha: string; recibido: number; recepciones: { id: string; cantidad: number; fecha: string; anulada: boolean }[] }
interface LineaDato {
  id: string; material: string; unidad: string; color: string | null; cantidad: number; nota: string | null;
  estado: EstadoLinea; comprado: number; recibido: number; compras?: CompraDato[];
}
interface PedidoDetalle {
  id: string; solicitante: string; proyectoId: string | null; proyecto: string | null; motivo: "stock" | "proyecto"; nota: string | null;
  creadoEn: string; estado: EstadoPedido; lineas: LineaDato[];
}

const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);
const soles = (n: number) => `S/ ${n.toFixed(2)}`;
type Abierto = { tipo: "compra" | "recepcion"; id: string } | null;

export function Pedido() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const pedido = useCarga<PedidoDetalle>(`/api/pedidos/${id}`);
  const verPrecios = usuario ? puedeVerPrecios(usuario.rol) : false;
  const proveedores = useCarga<{ nombre: string }[]>(verPrecios ? "/api/proveedores" : null);
  const puedeComprar = usuario ? puede(usuario.rol, "compra.registrar") : false;
  const puedeRecibir = usuario ? puede(usuario.rol, "recepcion.registrar") : false;
  const [abierto, setAbierto] = useState<Abierto>(null);
  const [error, setError] = useState<string | null>(null);

  if (pedido.error) return <div className="flex flex-col gap-3"><Mensaje>{pedido.error}</Mensaje><Link className="underline" to="/pedidos">← Pedidos</Link></div>;
  if (!pedido.datos) return <p className="text-gray-600">Cargando…</p>;
  const p = pedido.datos;

  async function enviar(ruta: string, cuerpo: unknown) {
    setError(null);
    try {
      await api(ruta, { method: "POST", body: JSON.stringify(cuerpo) });
      setAbierto(null);
      pedido.recargar();
      proveedores.recargar();
    } catch (e) {
      setError(mensajeDe(e));
    }
  }

  async function anular(recepcionId: string) {
    setError(null);
    try {
      await api(`/api/recepciones/${recepcionId}`, { method: "DELETE" });
      pedido.recargar();
    } catch (e) {
      setError(mensajeDe(e));
    }
  }

  function guardarCompra(e: FormEvent<HTMLFormElement>, lineaId: string) {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const valor = (n: string) => (campos.namedItem(n) as HTMLInputElement).value;
    void enviar(`/api/pedidos/lineas/${lineaId}/compras`, {
      proveedor: { nombre: valor("proveedor").trim() },
      cantidad: Number(valor("cantidad")),
      precioUnitario: Number(valor("precio")),
      incluyeIgv: (campos.namedItem("igv") as HTMLInputElement).checked,
    });
  }

  function guardarRecepcion(e: FormEvent<HTMLFormElement>, compraId: string) {
    e.preventDefault();
    void enviar(`/api/compras/${compraId}/recepciones`, { cantidad: Number((e.currentTarget.elements.namedItem("cantidad") as HTMLInputElement).value) });
  }

  return (
    <div className="flex flex-col gap-4">
      <Ubicacion><Link to="/pedidos">← Pedidos</Link></Ubicacion>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Pedido</h1>
        <EstadoGrande tono={TONO_ESTADO_PEDIDO[p.estado]}>{ETIQUETA_ESTADO_PEDIDO[p.estado]}</EstadoGrande>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Dato etiqueta="Para">{p.proyectoId ? <Link className="text-blue-700 hover:underline" to={`/proyectos/${p.proyectoId}`}>{p.proyecto}</Link> : "Stock del almacén"}</Dato>
        <Dato etiqueta="Pedido por">{p.solicitante}</Dato>
        <Dato etiqueta="Fecha">{fechaCorta(p.creadoEn)}</Dato>
      </div>
      {p.nota && <p className="text-gray-700">{p.nota}</p>}
      {error && <Mensaje>{error}</Mensaje>}

      {p.lineas.map((l) => {
        const porComprar = l.cantidad - l.comprado;
        return (
          <Tarjeta key={l.id} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{l.material}</p>
                {l.color && <p className="text-sm text-gray-600">Color: {l.color}</p>}
                {l.nota && <p className="text-sm text-gray-600">{l.nota}</p>}
              </div>
              <Etiqueta tono={TONO_ESTADO_LINEA[l.estado]}>{ETIQUETA_ESTADO_LINEA[l.estado]}</Etiqueta>
            </div>
            <p className="text-sm text-gray-700">Pedido: {numero(l.cantidad)} {l.unidad} · Comprado: {numero(l.comprado)} · Recibido: {numero(l.recibido)}</p>

            {l.compras?.map((k) => (
              <div key={k.id} className="flex flex-col gap-2 rounded-md bg-gray-50 p-3 text-sm">
                <p>
                  <span className="font-medium">{k.proveedor}</span> · {numero(k.cantidad)} {l.unidad} a {soles(k.precioUnitario)} ({k.incluyeIgv ? "con IGV" : "sin IGV"}) · {fechaCorta(k.fecha)}
                </p>
                <p className="text-gray-600">Recibido: {numero(k.recibido)} de {numero(k.cantidad)}</p>
                {k.recepciones.map((r) => (
                  <p key={r.id} className="flex flex-wrap items-center gap-2 text-gray-600">
                    <span>Recepción de {numero(r.cantidad)} {l.unidad} · {fechaCorta(r.fecha)}</span>
                    {r.anulada
                      ? <Etiqueta tono="error">Anulada</Etiqueta>
                      : puedeRecibir && <Boton variante="suave" onClick={() => anular(r.id)}>Anular</Boton>}
                  </p>
                ))}
                {puedeRecibir && k.recibido < k.cantidad && (abierto?.tipo === "recepcion" && abierto.id === k.id
                  ? (
                    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => guardarRecepcion(e, k.id)}>
                      <Campo etiqueta={`Cantidad recibida (${l.unidad})`} id={`recibida-${k.id}`} aria-label="Cantidad recibida" name="cantidad" type="number" min="0" step="any" defaultValue={k.cantidad - k.recibido} className="w-32" />
                      <Boton type="submit" variante="exito">Guardar recepción</Boton>
                      <Boton type="button" variante="suave" onClick={() => setAbierto(null)}>Cancelar</Boton>
                    </form>
                  )
                  : <div><Boton variante="suave" onClick={() => { setError(null); setAbierto({ tipo: "recepcion", id: k.id }); }}>Confirmar recepción</Boton></div>)}
              </div>
            ))}

            {puedeComprar && porComprar > 1e-9 && (abierto?.tipo === "compra" && abierto.id === l.id
              ? (
                <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => guardarCompra(e, l.id)}>
                  <Campo etiqueta="Proveedor" id={`proveedor-${l.id}`} aria-label="Proveedor" name="proveedor" list="lista-proveedores" defaultValue="" autoComplete="off" />
                  <Campo etiqueta={`Cantidad comprada (${l.unidad})`} id={`cantidad-${l.id}`} aria-label="Cantidad comprada" name="cantidad" type="number" min="0" step="any" defaultValue={porComprar} className="w-32" />
                  <Campo etiqueta="Precio por unidad (S/)" id={`precio-${l.id}`} aria-label="Precio por unidad (S/)" name="precio" type="number" min="0" step="any" defaultValue="" className="w-32" />
                  <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="igv" />El precio incluye IGV</label>
                  <Boton type="submit">Guardar compra</Boton>
                  <Boton type="button" variante="suave" onClick={() => setAbierto(null)}>Cancelar</Boton>
                </form>
              )
              : <div><Boton onClick={() => { setError(null); setAbierto({ tipo: "compra", id: l.id }); }}>Registrar compra</Boton></div>)}
          </Tarjeta>
        );
      })}
      {puedeComprar && <datalist id="lista-proveedores">{(proveedores.datos ?? []).map((v) => <option key={v.nombre} value={v.nombre} />)}</datalist>}
    </div>
  );
}
