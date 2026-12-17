import { Link, useParams } from "react-router-dom";
import { puedeVerPrecios } from "../../domain/permisos";
import { fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Celda, Etiqueta, Fila, Mensaje, Tabla } from "../ui";
import { useCarga } from "../useApi";

interface FilaPrecio {
  id: string; tipo: "compra" | "cotizacion"; proveedor: string; contacto: string | null; telefono: string | null; enlace: string | null;
  precioUnitario: number; incluyeIgv: boolean; precioConIgv: number; cantidad: number | null; fecha: string; referencia: string | null; plazoDias: number | null; color: string | null;
}
interface Historial { material: { id: string; nombre: string; unidad: string }; filas: FilaPrecio[] }

const soles = (n: number) => `S/ ${n.toFixed(2)}`;

export function PreciosMaterial() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const permitido = usuario ? puedeVerPrecios(usuario.rol) : false;
  const { datos, error, cargando } = useCarga<Historial>(permitido ? `/api/materiales/${id}/historial-precios` : null);

  if (usuario && !permitido) return <Mensaje>Tu rol no puede ver los precios</Mensaje>;
  const menor = datos && datos.filas.length > 1 ? Math.min(...datos.filas.map((f) => f.precioConIgv)) : null;

  return (
    <div className="flex flex-col gap-4">
      <Link to="/compras/precios" className="text-sm font-semibold text-blue-700 hover:underline">← Historial de precios</Link>
      <h1 className="text-2xl font-bold">Historial de precios{datos ? `: ${datos.material.nombre}` : ""}</h1>
      <p className="text-sm text-gray-600">Lo que se cotizó y lo que se compró de este material, del más reciente al más antiguo. Los precios se comparan con IGV incluido.</p>
      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && datos.filas.length === 0 && <p className="text-gray-700">Todavía no hay cotizaciones ni compras de este material</p>}
      {datos && datos.filas.length > 0 && (
        <Tabla columnas={["Fecha", "Proveedor", "Tipo", "Precio con IGV", "Cantidad", "Detalle"]}>
          {datos.filas.map((f) => (
            <Fila key={`${f.tipo}-${f.id}`} borde={f.tipo === "compra" ? "ok" : "neutro"}>
              <Celda etiqueta="Fecha">{fechaCorta(f.fecha)}</Celda>
              <Celda etiqueta="Proveedor">{f.proveedor}{f.telefono ? ` · ${f.telefono}` : ""}</Celda>
              <Celda etiqueta="Tipo"><Etiqueta tono={f.tipo === "compra" ? "ok" : "neutro"}>{f.tipo === "compra" ? "Compra" : "Cotización"}</Etiqueta></Celda>
              <Celda etiqueta="Precio con IGV">
                {soles(f.precioConIgv)} / {datos.material.unidad}
                {menor !== null && f.precioConIgv === menor && <> <Etiqueta tono="ok">Más bajo</Etiqueta></>}
              </Celda>
              <Celda etiqueta="Cantidad">{f.cantidad ?? "—"}</Celda>
              <Celda etiqueta="Detalle">{[f.color, f.referencia, f.plazoDias != null ? `${f.plazoDias} días` : null].filter(Boolean).join(" · ") || "—"}</Celda>
            </Fila>
          ))}
        </Tabla>
      )}
    </div>
  );
}
