import { Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./Layout";
import { SesionProvider, useSesion } from "./sesion";
import { pantalla } from "./pantalla";
import { ComprasInicio, ComprasLayout } from "./pages/Compras";
import { Inicio } from "./pages/Inicio";
import { ObrasLayout } from "./pages/Obras";

// Cada pantalla se descarga la primera vez que se abre; al inicio solo viaja el marco y la pantalla de entrada.
const Checklists = pantalla(() => import("./pages/Checklists").then((m) => m.Checklists));
const Facturas = pantalla(() => import("./pages/Facturas").then((m) => m.Facturas));
const ComprasPrecios = pantalla(() => import("./pages/ComprasPrecios").then((m) => m.ComprasPrecios));
const Despiece = pantalla(() => import("./pages/Despiece").then((m) => m.Despiece));
const Etiquetas = pantalla(() => import("./pages/Etiquetas").then((m) => m.Etiquetas));
const Item = pantalla(() => import("./pages/Item").then((m) => m.Item));
const Login = pantalla(() => import("./pages/Login").then((m) => m.Login));
const Materiales = pantalla(() => import("./pages/Materiales").then((m) => m.Materiales));
const Modelo = pantalla(() => import("./pages/Modelo").then((m) => m.Modelo));
const Modelos = pantalla(() => import("./pages/Modelos").then((m) => m.Modelos));
const NuevoPedido = pantalla(() => import("./pages/NuevoPedido").then((m) => m.NuevoPedido));
const Optimizacion = pantalla(() => import("./pages/Optimizacion").then((m) => m.Optimizacion));
const Pedido = pantalla(() => import("./pages/Pedido").then((m) => m.Pedido));
const Pedidos = pantalla(() => import("./pages/Pedidos").then((m) => m.Pedidos));
const PreciosMaterial = pantalla(() => import("./pages/PreciosMaterial").then((m) => m.PreciosMaterial));
const Pendientes = pantalla<{ soloPedidos?: boolean }>(() => import("./pages/Pendientes").then((m) => m.Pendientes));
const Proveedores = pantalla(() => import("./pages/Proveedores").then((m) => m.Proveedores));
const Proyecto = pantalla(() => import("./pages/Proyecto").then((m) => m.Proyecto));
const Proyectos = pantalla(() => import("./pages/Proyectos").then((m) => m.Proyectos));
const ResumenCompras = pantalla(() => import("./pages/Resumen").then((m) => m.ResumenCompras));
const Requerimiento = pantalla(() => import("./pages/Requerimiento").then((m) => m.Requerimiento));
const TrabajoArea = pantalla(() => import("./pages/TrabajoArea").then((m) => m.TrabajoArea));

const Cargando = () => <p className="p-6 text-gray-600">Cargando…</p>;

function Protegida() {
  const { usuario, cargando } = useSesion();
  const lugar = useLocation();
  if (cargando) return <Cargando />;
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
        <Route path="/entrar" element={<Suspense fallback={<Cargando />}><Login /></Suspense>} />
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
          <Route path="/materiales" element={<Navigate to="/almacen" replace />} />
          <Route path="/checklists" element={<Checklists />} />
          <Route path="*" element={<p className="text-gray-700">Esta página no existe</p>} />
        </Route>
      </Routes>
    </SesionProvider>
  );
}
