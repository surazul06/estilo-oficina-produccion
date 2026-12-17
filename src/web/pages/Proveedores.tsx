import { Link } from "react-router-dom";
import { puedeVerPrecios } from "../../domain/permisos";
import { fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Celda, Fila, Mensaje, Tabla } from "../ui";
import { useCarga } from "../useApi";

interface ProveedorFila { id: string; nombre: string; contacto: string | null; telefono: string | null; enlace: string | null; nota: string | null; compras: number; ultimaCompra: string | null }

export function Proveedores() {
  const { usuario } = useSesion();
  const permitido = usuario ? puedeVerPrecios(usuario.rol) : false;
  const { datos, error, cargando } = useCarga<ProveedorFila[]>(permitido ? "/api/proveedores/resumen" : null);

  if (usuario && !permitido) return <Mensaje>Tu rol no puede ver los proveedores</Mensaje>;
  return (
    <div className="flex flex-col gap-4">
      <Link to="/pedidos" className="text-sm font-semibold text-blue-700 hover:underline">← Pedidos</Link>
      <h1 className="text-2xl font-bold">Proveedores</h1>
      <p className="text-sm text-gray-600">A quién se le ha comprado, cuántas veces y cuándo fue la última compra.</p>
      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && datos.length === 0 && <p className="text-gray-700">Todavía no hay proveedores</p>}
      {datos && datos.length > 0 && (
        <Tabla columnas={["Proveedor", "Contacto", "Compras", "Última compra"]}>
          {datos.map((p) => (
            <Fila key={p.id} borde="neutro">
              <Celda etiqueta="Proveedor">{p.nombre}</Celda>
              <Celda etiqueta="Contacto">{[p.contacto, p.telefono, p.enlace].filter(Boolean).join(" · ") || "—"}</Celda>
              <Celda etiqueta="Compras">{p.compras}</Celda>
              <Celda etiqueta="Última compra">{p.ultimaCompra ? fechaCorta(p.ultimaCompra) : "—"}</Celda>
            </Fila>
          ))}
        </Tabla>
      )}
    </div>
  );
}
