import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./Layout";
import { SesionProvider, useSesion } from "./sesion";
import { Checklists } from "./pages/Checklists";
import { Facturas } from "./pages/Facturas";
import { ComprasInicio, ComprasLayout } from "./pages/Compras";
import { ComprasPrecios } from "./pages/ComprasPrecios";
import { Despiece } from "./pages/Despiece";
import { Etiquetas } from "./pages/Etiquetas";
import { Item } from "./pages/Item";
import { Login } from "./pages/Login";
import { Conteo } from "./pages/Conteo";
import { Materiales } from "./pages/Materiales";
import { Modelo } from "./pages/Modelo";
import { Modelos } from "./pages/Modelos";
import { NuevoPedido } from "./pages/NuevoPedido";
import { Optimizacion } from "./pages/Optimizacion";
import { Pedido } from "./pages/Pedido";
import { Pedidos } from "./pages/Pedidos";
import { PreciosMaterial } from "./pages/PreciosMaterial";
import { Pendientes } from "./pages/Pendientes";
import { Proveedores } from "./pages/Proveedores";
import { Proyecto } from "./pages/Proyecto";
import { Proyectos } from "./pages/Proyectos";
import { ResumenCompras } from "./pages/Resumen";
import { ObrasLayout } from "./pages/Obras";
import { Inicio } from "./pages/Inicio";
import { Requerimiento } from "./pages/Requerimiento";
import { TrabajoArea } from "./pages/TrabajoArea";

function Protegida() {
  const { usuario, cargando } = useSesion();
  const lugar = useLocation();
  if (cargando) return <p className="p-6 text-gray-600">Cargando…</p>;
  if (!usuario) {
    // Se recuerda a dónde iba para volver ahí después de entrar (también con un enlace de WhatsApp).
    sessionStorage.setItem("destino", lugar.pathname + lugar.search);
    return <Navigate to="/entrar" replace />;
  }
  return <Layout />;
}

export function App() {
  return (
    <SesionProvider>
      <Routes>
        <Route path="/entrar" element={<Login />} />
        <Route element={<Protegida />}>
          <Route path="/" element={<Inicio />} />
          <Route path="/pendientes" element={<Pendientes />} />
          <Route path="/proyectos/:id" element={<Proyecto />} />
          <Route path="/proyectos/:id/items/:itemId" element={<Item />} />
          <Route path="/proyectos/:id/items/:itemId/despiece" element={<Despiece />} />
          <Route path="/proyectos/:id/requerimiento" element={<Requerimiento />} />
          <Route path="/proyectos/:id/optimizacion" element={<Optimizacion />} />
          <Route path="/proyectos/:id/trabajo" element={<TrabajoArea />} />
          <Route path="/proyectos/:id/etiquetas" element={<Etiquetas />} />
          <Route path="/compras" element={<ComprasInicio />} />
          <Route element={<ComprasLayout />}>
            <Route path="/pedidos" element={<Pedidos />} />
            <Route path="/pedidos/nuevo" element={<NuevoPedido />} />
            <Route path="/pedidos/:id" element={<Pedido />} />
            <Route path="/compras/pendientes" element={<Pendientes soloPedidos />} />
                        <Route path="/compras/precios" element={<ComprasPrecios />} />
            <Route path="/materiales/:id/precios" element={<PreciosMaterial />} />
            <Route path="/proveedores" element={<Proveedores />} />
            <Route path="/facturas" element={<Facturas />} />
            <Route path="/resumen" element={<ResumenCompras />} />
          </Route>
          <Route path="/compras/stock" element={<Navigate to="/almacen" replace />} />
          <Route element={<ObrasLayout />}>
            <Route path="/proyectos" element={<Proyectos />} />
            <Route path="/modelos" element={<Modelos />} />
          </Route>
          <Route path="/modelos/:id" element={<Modelo />} />
          <Route path="/almacen" element={<Materiales />} />
          <Route path="/almacen/conteo" element={<Conteo />} />
          <Route path="/materiales" element={<Navigate to="/almacen" replace />} />
          <Route path="/checklists" element={<Checklists />} />
          <Route path="*" element={<p className="text-gray-700">Esta página no existe</p>} />
        </Route>
      </Routes>
    </SesionProvider>
  );
}
