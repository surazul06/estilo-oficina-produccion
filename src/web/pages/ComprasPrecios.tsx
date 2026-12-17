import { Link } from "react-router-dom";
import { puedeVerPrecios } from "../../domain/permisos";
import { fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Celda, Fila, Mensaje, Tabla } from "../ui";
import { useCarga } from "../useApi";

interface FilaPrecio { materialId: string; material: string; unidad: string; ultimo: { precio: number; proveedor: string; fecha: string }; masBajo: { precio: number; proveedor: string }; proveedores: number; registros: number }
const soles = (n: number) => `S/ ${n.toFixed(2)}`;

/** Índice del historial de precios: cada material con lo último que se pagó o cotizó y lo más barato que se ha conseguido. */
export function ComprasPrecios() {
  const { usuario } = useSesion();
  const permitido = usuario ? puedeVerPrecios(usuario.rol) : false;
  const { datos, error, cargando } = useCarga<FilaPrecio[]>(permitido ? "/api/materiales-precios" : null);
  if (usuario && !permitido) return <Mensaje>Tu rol no puede ver los precios</Mensaje>;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Historial de precios</h1>
      <p className="text-sm text-gray-600">Cada material con su último precio y el más bajo conseguido (con IGV incluido). Abre uno para ver todo el historial con proveedores y contactos.</p>
      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && datos.length === 0 && <p className="text-gray-700">Todavía no hay cotizaciones ni compras</p>}
      {datos && datos.length > 0 && (
        <Tabla columnas={["Material", "Último precio", "Más bajo", "Proveedores", ""]}>
          {datos.map((g) => (
            <Fila key={g.materialId} borde="neutro">
              <Celda etiqueta="Material">{g.material}</Celda>
              <Celda etiqueta="Último precio">{soles(g.ultimo.precio)} / {g.unidad}<span className="block text-xs text-gray-500">{g.ultimo.proveedor} · {fechaCorta(g.ultimo.fecha)}</span></Celda>
              <Celda etiqueta="Más bajo">{soles(g.masBajo.precio)} / {g.unidad}<span className="block text-xs text-gray-500">{g.masBajo.proveedor}</span></Celda>
              <Celda etiqueta="Proveedores">{g.proveedores}</Celda>
              <Celda etiqueta=""><Link className="font-semibold text-blue-700 hover:underline" to={`/materiales/${g.materialId}/precios`}>Ver historial</Link></Celda>
            </Fila>
          ))}
        </Tabla>
      )}
    </div>
  );
}
