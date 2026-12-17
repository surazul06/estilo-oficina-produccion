import { useState } from "react";
import { Link } from "react-router-dom";
import { puede, puedeVerPrecios } from "../../domain/permisos";
import { api } from "../api";
import { ETIQUETA_COMPROBANTE, NOMBRE_TIPO, TONO_COMPROBANTE, type ComprobanteDato } from "../componentes/PagosCompra";
import { fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Boton, Celda, Etiqueta, Fila, Mensaje, Pestanas, Tabla } from "../ui";
import { mensajeDe, useCarga } from "../useApi";

interface FilaComprobante { id: string; tipo: ComprobanteDato["tipo"]; numero: string; proveedor: string; monto: number; esperado: number; fecha: string; estado: ComprobanteDato["estado"]; archivoId: string | null; subidoPor: string; pedidos: string[] }
type Vista = "pendiente" | "en_revision" | "controlado";
const PESTANAS: { valor: Vista; texto: string }[] = [{ valor: "pendiente", texto: "Por controlar" }, { valor: "en_revision", texto: "En revisión" }, { valor: "controlado", texto: "Controladas" }];
const soles = (n: number) => `S/ ${n.toFixed(2)}`;

/** Bandeja de Contabilidad: las facturas y boletas que suben Almacén, Planta y Compras, para controlarlas. */
export function Facturas() {
  const { usuario } = useSesion();
  const permitido = usuario ? puedeVerPrecios(usuario.rol) : false;
  const puedeControlar = usuario ? puede(usuario.rol, "comprobante.controlar") : false;
  const [vista, setVista] = useState<Vista>("pendiente");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const { datos, error: errorCarga, cargando, recargar } = useCarga<FilaComprobante[]>(permitido ? `/api/comprobantes?estado=${vista}` : null);

  if (usuario && !permitido) return <Mensaje>Tu rol no puede ver los comprobantes</Mensaje>;

  async function controlar(f: FilaComprobante) {
    if (enviando) return;
    setEnviando(true);
    setError(null);
    try { await api(`/api/comprobantes/${f.id}/controlar`, { method: "POST" }); } catch (e) { setError(mensajeDe(e)); } finally { setEnviando(false); recargar(); }
  }
  const verArchivo = (id: string) => void api<{ url: string }>(`/api/archivos/${id}/url`).then((r) => window.open(r.url, "_blank", "noopener")).catch((e: unknown) => setError(mensajeDe(e)));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Comprobantes</h1>
      <p className="text-sm text-gray-600">Las facturas y boletas de venta de las compras. Contabilidad las controla; si el monto no cuadra con lo comprado quedan «en revisión», sin frenar la compra ni el pago.</p>
      <Pestanas etiqueta="Estado del comprobante" valor={vista} opciones={PESTANAS} alCambiar={setVista} />
      {(error ?? errorCarga) && <Mensaje>{error ?? errorCarga}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && datos.length === 0 && <p className="text-gray-700">No hay comprobantes en este estado</p>}
      {datos && datos.length > 0 && (
        <Tabla columnas={["Fecha", "Comprobante", "Proveedor", "Monto", "Compras", "Estado", ""]}>
          {datos.map((f) => (
            <Fila key={f.id} borde={TONO_COMPROBANTE[f.estado]}>
              <Celda etiqueta="Fecha">{fechaCorta(f.fecha)}</Celda>
              <Celda etiqueta="Comprobante">{NOMBRE_TIPO[f.tipo]} {f.numero}<span className="block text-xs text-gray-500">Subido por {f.subidoPor}</span></Celda>
              <Celda etiqueta="Proveedor">{f.proveedor}</Celda>
              <Celda etiqueta="Monto">{soles(f.monto)}{Math.abs(f.monto - f.esperado) > 0.1 && <span className="block text-xs text-red-700">Lo comprado suma {soles(f.esperado)}</span>}</Celda>
              <Celda etiqueta="Compras">{f.pedidos.map((id) => <Link key={id} className="mr-2 text-blue-700 hover:underline" to={`/pedidos/${id}`}>Ver pedido</Link>)}</Celda>
              <Celda etiqueta="Estado"><Etiqueta tono={TONO_COMPROBANTE[f.estado]}>{ETIQUETA_COMPROBANTE[f.estado]}</Etiqueta></Celda>
              <Celda etiqueta="">
                <div className="flex flex-wrap gap-2">
                  {f.archivoId && <Boton variante="suave" aria-label={`Ver archivo de ${f.numero}`} onClick={() => verArchivo(f.archivoId!)}>Ver archivo</Boton>}
                  {puedeControlar && f.estado !== "controlado" && <Boton variante="exito" disabled={enviando} aria-label={`Marcar ${f.numero} como controlado`} onClick={() => void controlar(f)}>Marcar controlado</Boton>}
                </div>
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}
    </div>
  );
}
