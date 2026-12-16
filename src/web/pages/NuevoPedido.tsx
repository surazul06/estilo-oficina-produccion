import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { normalizarTexto } from "../../domain/texto";
import { esUnidadEntera } from "../../domain/unidades";
import { api } from "../api";
import { useSesion } from "../sesion";
import { Boton, Campo, Mensaje, Selector, Tarjeta, Ubicacion } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import type { ProyectoFila } from "./Proyectos";

interface MaterialLista { id: string; nombre: string; unidadCompra: string }
interface Linea { clave: number; materialId: string; nombre: string; unidad: string; color: string; cantidad: string }
interface ProyectoConItems { items: { id: string; descripcion: string }[] }

export function NuevoPedido() {
  const { usuario } = useSesion();
  const irA = useNavigate();
  const materiales = useCarga<MaterialLista[]>("/api/materiales");
  const proyectos = useCarga<ProyectoFila[]>("/api/proyectos");
  const [motivo, setMotivo] = useState<"stock" | "proyecto">("stock");
  const [proyectoId, setProyectoId] = useState("");
  const [itemId, setItemId] = useState("");
  const detalle = useCarga<ProyectoConItems>(motivo === "proyecto" && proyectoId ? `/api/proyectos/${proyectoId}` : null);
  const [busqueda, setBusqueda] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  // Cada línea lleva una clave propia: con el índice como key, quitar una del medio reutilizaría los campos de otra.
  const siguienteClave = useRef(0);
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (usuario && !puede(usuario.rol, "pedido.crear")) return <Mensaje>No tienes permiso para crear pedidos.</Mensaje>;

  const clave = normalizarTexto(busqueda.trim());
  const encontrados = clave === "" ? [] : (materiales.datos ?? []).filter((m) => normalizarTexto(m.nombre).includes(clave)).slice(0, 8);
  const cambiar = (i: number, parte: Partial<Linea>) => setLineas((ls) => ls.map((l, k) => (k === i ? { ...l, ...parte } : l)));

  async function crear() {
    setError(null);
    if (motivo === "proyecto" && !proyectoId) { setError("Elige el proyecto"); return; }
    if (lineas.length === 0) { setError("Agrega al menos un material"); return; }
    const malo = lineas.find((l) => !(Number(l.cantidad) > 0));
    if (malo) { setError(`Pon la cantidad de ${malo.nombre} (mayor que 0)`); return; }
    setEnviando(true);
    try {
      const cuerpo = {
        ...(motivo === "proyecto" ? { proyectoId, ...(itemId ? { itemId } : {}) } : {}),
        ...(nota.trim() ? { nota: nota.trim() } : {}),
        lineas: lineas.map((l) => ({ materialId: l.materialId, cantidad: Number(l.cantidad), ...(l.color.trim() ? { color: l.color.trim() } : {}) })),
      };
      const { id } = await api<{ id: string }>("/api/pedidos", { method: "POST", body: JSON.stringify(cuerpo) });
      irA(`/pedidos/${id}`);
    } catch (e) {
      setError(mensajeDe(e));
      setEnviando(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Ubicacion><Link to="/pedidos">← Pedidos</Link></Ubicacion>
      <h1 className="text-2xl font-bold">Nuevo pedido</h1>
      <Tarjeta className="flex flex-col gap-3">
        <Selector etiqueta="¿Para qué es el pedido?" id="motivo" value={motivo} onChange={(e) => { setMotivo(e.target.value as "stock" | "proyecto"); setProyectoId(""); setItemId(""); }}
          opciones={[{ valor: "stock", texto: "Reponer el stock del almacén" }, { valor: "proyecto", texto: "Para un proyecto" }]} />
        {motivo === "proyecto" && (
          <>
            <Selector etiqueta="Proyecto" id="proyecto" value={proyectoId} onChange={(e) => { setProyectoId(e.target.value); setItemId(""); }}
              opciones={[{ valor: "", texto: "Elige un proyecto" }, ...(proyectos.datos ?? []).map((p) => ({ valor: p.id, texto: p.nombre }))]} />
            {proyectoId && (
              <Selector etiqueta="Ítem (opcional)" id="item" value={itemId} onChange={(e) => setItemId(e.target.value)}
                opciones={[{ valor: "", texto: "Todo el proyecto" }, ...(detalle.datos?.items ?? []).map((i) => ({ valor: i.id, texto: i.descripcion }))]} />
            )}
          </>
        )}
      </Tarjeta>

      <Tarjeta className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Materiales</h2>
        <Campo etiqueta="Buscar material" id="buscar" defaultValue="" onInput={(e) => setBusqueda(e.currentTarget.value)} autoComplete="off" placeholder="Escribe parte del nombre" />
        {clave !== "" && encontrados.length === 0 && materiales.datos && (
          <p className="text-sm text-gray-700">No hay ningún material con ese nombre. Primero créalo en <Link className="font-semibold text-blue-700 underline" to="/materiales">Materiales</Link>.</p>
        )}
        {encontrados.length > 0 && (
          <ul className="flex flex-col gap-1">
            {encontrados.map((m) => (
              <li key={m.id}>
                <Boton variante="suave" className="w-full text-left" onClick={() => setLineas((ls) => [...ls, { clave: siguienteClave.current++, materialId: m.id, nombre: m.nombre, unidad: m.unidadCompra, color: "", cantidad: "" }])}>Agregar {m.nombre}</Boton>
              </li>
            ))}
          </ul>
        )}
        {lineas.length > 0 && (
          <ul className="flex flex-col gap-3 border-t border-gray-200 pt-3">
            {lineas.map((l, i) => (
              <li key={l.clave} className="flex flex-wrap items-end gap-3">
                <span className="min-w-40 flex-1 font-medium">{l.nombre}</span>
                <Campo etiqueta="Color (si tiene)" id={`color-${l.clave}`} aria-label={`Color de ${l.nombre}`} defaultValue="" onInput={(e) => cambiar(i, { color: e.currentTarget.value })} className="w-36" />
                <Campo etiqueta={`Cantidad (${l.unidad})`} id={`cantidad-${l.clave}`} aria-label={`Cantidad de ${l.nombre}`} type="number" min="0" step={esUnidadEntera(l.unidad) ? "1" : "any"} defaultValue="" onInput={(e) => cambiar(i, { cantidad: e.currentTarget.value })} className="w-28" />
                <Boton variante="suave" aria-label={`Quitar ${l.nombre}`} onClick={() => setLineas((ls) => ls.filter((_, k) => k !== i))}>Quitar</Boton>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <Campo etiqueta="Nota del pedido" id="nota" aria-label="Nota del pedido" defaultValue="" onInput={(e) => setNota(e.currentTarget.value)} placeholder="Opcional" />
      {error && <Mensaje>{error}</Mensaje>}
      <div><Boton disabled={enviando} onClick={crear}>Crear pedido</Boton></div>
    </div>
  );
}
