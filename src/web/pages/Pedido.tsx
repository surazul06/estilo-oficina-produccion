import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { puede, puedeVerPrecios } from "../../domain/permisos";
import { esUnidadEntera } from "../../domain/unidades";
import { api } from "../api";
import { fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Boton, Campo, Dato, Etiqueta, EstadoGrande, Mensaje, Tarjeta, Ubicacion } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import { ETIQUETA_ESTADO_LINEA, ETIQUETA_ESTADO_PEDIDO, TONO_ESTADO_LINEA, TONO_ESTADO_PEDIDO, type EstadoLinea, type EstadoPedido } from "./Pedidos";

interface CompraDato { id: string; anulada?: boolean; proveedor: string; cantidad: number; precioUnitario: number; incluyeIgv: boolean; fecha: string; recibido: number; recepciones: { id: string; cantidad: number; fecha: string; anulada: boolean }[] }
interface LineaDato {
  id: string; material: string; unidad: string; color: string | null; cantidad: number; nota: string | null;
  estado: EstadoLinea; comprado: number; recibido: number; compras?: CompraDato[];
}
interface PedidoDetalle {
  id: string; solicitante: string; proyectoId: string | null; proyecto: string | null; motivo: "stock" | "proyecto"; nota: string | null;
  creadoEn: string; estado: EstadoPedido; lineas: LineaDato[];
}

const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);
// Evita que una resta como 0.3 - 0.1 se muestre como 0.19999999999999998.
const redondear = (n: number) => Math.round(n * 1e6) / 1e6;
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
  const puedeCorregir = usuario ? puede(usuario.rol, "pedido.corregir") : false;
  const [corrigiendo, setCorrigiendo] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<Abierto>(null);
  const [error, setError] = useState<string | null>(null);
  // Mientras una petición está en curso no se aceptan más clics: un doble clic no debe registrar dos veces.
  const [enviando, setEnviando] = useState(false);

  if (pedido.error) return <div className="flex flex-col gap-3"><Mensaje>{pedido.error}</Mensaje><Link className="underline" to="/pedidos">← Pedidos</Link></div>;
  if (!pedido.datos) return <p className="text-gray-600">Cargando…</p>;
  const p = pedido.datos;
  const cancelado = p.estado === "anulado";
  const sinCompras = p.lineas.every((l) => l.comprado <= 1e-9);

  async function ejecutar(accion: () => Promise<unknown>, alTerminar?: () => void) {
    if (enviando) return;
    setError(null);
    setEnviando(true);
    try {
      await accion();
      alTerminar?.();
    } catch (e) {
      setError(mensajeDe(e));
    } finally {
      setEnviando(false);
      pedido.recargar(); // con éxito o con error, la pantalla vuelve a mostrar lo que hay ahora
    }
  }

  const enviar = (ruta: string, cuerpo: unknown) => ejecutar(() => api(ruta, { method: "POST", body: JSON.stringify(cuerpo) }), () => { setAbierto(null); proveedores.recargar(); });
  const cancelarPedido = () => window.confirm("¿Cancelar este pedido? Queda marcado como cancelado y deja de aparecer en Pendientes.") && ejecutar(() => api(`/api/pedidos/${id}`, { method: "DELETE" }));
  const quitarLinea = (lineaId: string, nombre: string) => window.confirm(`¿Quitar ${nombre} del pedido?`) && ejecutar(() => api(`/api/pedidos/lineas/${lineaId}`, { method: "DELETE" }));
  const anularCompra = (compraId: string) => window.confirm("¿Anular esta compra? Lo comprado vuelve a quedar por comprar.") && ejecutar(() => api(`/api/compras/${compraId}`, { method: "DELETE" }));
  const corregirCantidad = (e: FormEvent<HTMLFormElement>, lineaId: string) => {
    e.preventDefault();
    void ejecutar(() => api(`/api/pedidos/lineas/${lineaId}`, { method: "PATCH", body: JSON.stringify({ cantidad: Number((e.currentTarget.elements.namedItem("cantidad") as HTMLInputElement).value) }) }), () => setCorrigiendo(null));
  };
  const anular = (recepcionId: string) => window.confirm("¿Anular esta recepción? El stock volverá a bajar.") && ejecutar(() => api(`/api/recepciones/${recepcionId}`, { method: "DELETE" }));

  function guardarCompra(e: FormEvent<HTMLFormElement>, lineaId: string) {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const valor = (n: string) => (campos.namedItem(n) as HTMLInputElement).value;
    // Un precio en blanco no es lo mismo que 0: se pide escribirlo (un 0 a propósito sí vale).
    if (valor("precio").trim() === "") { setError("Escribe el precio por unidad"); return; }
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
      {cancelado && <Mensaje tono="aviso">Este pedido fue cancelado. Ya no cuenta en Pendientes ni admite compras.</Mensaje>}
      {puedeCorregir && !cancelado && sinCompras && <div><Boton variante="peligro" disabled={enviando} onClick={cancelarPedido}>Cancelar pedido</Boton></div>}
      {error && <Mensaje>{error}</Mensaje>}

      {p.lineas.map((l) => {
        const porComprar = redondear(l.cantidad - l.comprado);
        const paso = esUnidadEntera(l.unidad) ? "1" : "any";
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
            {puedeCorregir && !cancelado && (corrigiendo === l.id
              ? (
                <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => corregirCantidad(e, l.id)}>
                  <Campo etiqueta={`Cantidad pedida (${l.unidad})`} id={`corregir-${l.id}`} aria-label={`Nueva cantidad de ${l.material}`} name="cantidad" type="number" min="0" step={paso} defaultValue={l.cantidad} className="w-32" />
                  <Boton type="submit" disabled={enviando}>Guardar cantidad</Boton>
                  <Boton type="button" variante="suave" onClick={() => setCorrigiendo(null)}>Cancelar</Boton>
                </form>
              )
              : (
                <div className="flex flex-wrap gap-2">
                  <Boton variante="suave" aria-label={`Corregir cantidad de ${l.material}`} onClick={() => { setError(null); setCorrigiendo(l.id); }}>Corregir cantidad</Boton>
                  {p.lineas.length > 1 && l.comprado <= 1e-9 && <Boton variante="suave" disabled={enviando} aria-label={`Quitar ${l.material}`} onClick={() => quitarLinea(l.id, l.material)}>Quitar línea</Boton>}
                </div>
              ))}

            {l.compras?.map((k) => (
              <div key={k.id} className="flex flex-col gap-2 rounded-md bg-gray-50 p-3 text-sm">
                <p>
                  <span className="font-medium">{k.proveedor}</span> · {numero(k.cantidad)} {l.unidad} a {soles(k.precioUnitario)} ({k.incluyeIgv ? "con IGV" : "sin IGV"}) · {fechaCorta(k.fecha)}
                </p>
                {k.anulada && <p><Etiqueta tono="error">Compra anulada</Etiqueta></p>}
                {!k.anulada && <p className="text-gray-600">Recibido: {numero(k.recibido)} de {numero(k.cantidad)}</p>}
                {!k.anulada && puedeComprar && !cancelado && k.recepciones.every((r) => r.anulada) && (
                  <div><Boton variante="suave" disabled={enviando} aria-label={`Anular compra a ${k.proveedor}`} onClick={() => anularCompra(k.id)}>Anular compra</Boton></div>
                )}
                {k.recepciones.map((r) => (
                  <p key={r.id} className="flex flex-wrap items-center gap-2 text-gray-600">
                    <span>Recepción de {numero(r.cantidad)} {l.unidad} · {fechaCorta(r.fecha)}</span>
                    {r.anulada
                      ? <Etiqueta tono="error">Anulada</Etiqueta>
                      : puedeRecibir && <Boton variante="suave" disabled={enviando} aria-label={`Anular recepción de ${numero(r.cantidad)} ${l.unidad}`} onClick={() => anular(r.id)}>Anular</Boton>}
                  </p>
                ))}
                {puedeRecibir && !k.anulada && !cancelado && k.recibido < k.cantidad && (abierto?.tipo === "recepcion" && abierto.id === k.id
                  ? (
                    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => guardarRecepcion(e, k.id)}>
                      <Campo etiqueta={`Cantidad recibida (${l.unidad})`} id={`recibida-${k.id}`} aria-label="Cantidad recibida" name="cantidad" type="number" min="0" step={paso} defaultValue={redondear(k.cantidad - k.recibido)} className="w-32" />
                      <Boton type="submit" variante="exito" disabled={enviando}>Guardar recepción</Boton>
                      <Boton type="button" variante="suave" onClick={() => setAbierto(null)}>Cancelar</Boton>
                    </form>
                  )
                  : <div><Boton variante="suave" aria-label={`Confirmar recepción de ${l.material}`} onClick={() => { setError(null); setAbierto({ tipo: "recepcion", id: k.id }); }}>Confirmar recepción</Boton></div>)}
              </div>
            ))}

            {puedeComprar && !cancelado && porComprar > 1e-9 && (abierto?.tipo === "compra" && abierto.id === l.id
              ? (
                <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => guardarCompra(e, l.id)}>
                  <Campo etiqueta="Proveedor" id={`proveedor-${l.id}`} aria-label="Proveedor" name="proveedor" list="lista-proveedores" defaultValue="" autoComplete="off" />
                  <Campo etiqueta={`Cantidad comprada (${l.unidad})`} id={`cantidad-${l.id}`} aria-label="Cantidad comprada" name="cantidad" type="number" min="0" step={paso} defaultValue={porComprar} className="w-32" />
                  <Campo etiqueta="Precio por unidad (S/)" id={`precio-${l.id}`} aria-label="Precio por unidad (S/)" name="precio" type="number" min="0" step="any" defaultValue="" className="w-32" />
                  <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="igv" />El precio incluye IGV</label>
                  <Boton type="submit" disabled={enviando}>Guardar compra</Boton>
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
