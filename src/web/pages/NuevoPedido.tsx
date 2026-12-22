import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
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
interface Parecido { id: string; nombre: string; tipo: string; unidad: string; stock: { color: string | null; cantidad: number }[] }
interface Pendiente { pedidoId: string; solicitante: string; proyecto: string | null; pedido: number; comprado: number; recibido: number; porRecibir: number }
const TIPOS = [
  { valor: "accesorio", texto: "Accesorio" }, { valor: "tablero", texto: "Tablero" }, { valor: "tubo", texto: "Tubo" }, { valor: "pintura", texto: "Pintura" },
  { valor: "herramienta", texto: "Herramienta" }, { valor: "insumo", texto: "Insumo" }, { valor: "embalaje", texto: "Embalaje" }, { valor: "electrico", texto: "Material eléctrico" }, { valor: "otro", texto: "Otro" },
];
const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);

/** Aviso (no bloquea) cuando ya hay pedido o comprado sin recibir lo mismo, con el stock que hay en Almacén. */
function AvisoDuplicado({ materialId, color, unidad }: { materialId: string; color: string; unidad: string }) {
  // El color se consulta cuando se deja de escribir, no en cada tecla.
  const [consulta, setConsulta] = useState(color);
  useEffect(() => { const t = setTimeout(() => setConsulta(color), 400); return () => clearTimeout(t); }, [color]);
  const { datos } = useCarga<{ pendientes: Pendiente[]; enStock: number | null }>(`/api/pedidos-pendientes-de-material?materialId=${encodeURIComponent(materialId)}&color=${encodeURIComponent(consulta.trim())}`);
  if (!datos || (datos.pendientes.length === 0 && (datos.enStock ?? 0) <= 0)) return null;
  return (
    <div role="status" className="basis-full rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      {datos.pendientes.length > 0 && (
        <>
          <p className="font-semibold">Ya hay pedido sin recibir de esto. Revisa que no lo estés pidiendo dos veces:</p>
          <ul className="mt-1 list-disc pl-5">
            {datos.pendientes.map((x) => (
              <li key={x.pedidoId}>
                <Link className="underline" to={`/pedidos/${x.pedidoId}`}>{x.proyecto ?? "Stock del almacén"} · {x.solicitante}</Link>: faltan por recibir {numero(x.porRecibir)} {unidad} (pedidos {numero(x.pedido)}, comprados {numero(x.comprado)}, recibidos {numero(x.recibido)})
              </li>
            ))}
          </ul>
        </>
      )}
      {(datos.enStock ?? 0) > 0 && <p className="mt-1">En el almacén hay {numero(datos.enStock!)} {unidad} en stock.</p>}
    </div>
  );
}

/** Crear un material que no está en la biblioteca, viendo antes los parecidos y su stock real. */
function MaterialNuevo({ nombreInicial, alCrear, alCerrar }: { nombreInicial: string; alCrear: (m: { id: string; nombre: string; unidadCompra: string }) => void; alCerrar: () => void }) {
  const [nombre, setNombre] = useState(nombreInicial);
  const [tipo, setTipo] = useState("accesorio");
  const [unidad, setUnidad] = useState("unidad");
  const [revise, setRevise] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [consulta, setConsulta] = useState(nombreInicial);
  useEffect(() => { const t = setTimeout(() => setConsulta(nombre), 300); return () => clearTimeout(t); }, [nombre]);
  const parecidos = useCarga<Parecido[]>(consulta.trim() ? `/api/materiales/parecidos?nombre=${encodeURIComponent(consulta.trim())}` : null);
  const lista = parecidos.datos ?? [];

  async function crear() {
    setError(null);
    if (!nombre.trim()) { setError("Escribe el nombre del material"); return; }
    if (lista.length > 0 && !revise) { setError("Marca que revisaste los materiales parecidos de la lista"); return; }
    setEnviando(true);
    try {
      const m = await api<{ id: string; nombre: string; unidadCompra: string }>("/api/materiales/desde-pedido", { method: "POST", body: JSON.stringify({ nombre: nombre.trim(), tipo, unidad: unidad.trim() }) });
      alCrear(m);
    } catch (e) {
      setError(mensajeDe(e));
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-gray-200 bg-gray-50 p-3">
      <h3 className="font-semibold">Material nuevo</h3>
      <div className="flex flex-wrap items-end gap-3">
        <Campo etiqueta="Nombre del material" id="nuevo-nombre" defaultValue={nombreInicial} onInput={(e) => { setNombre(e.currentTarget.value); setRevise(false); }} autoComplete="off" />
        <Selector etiqueta="Tipo" id="nuevo-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} opciones={TIPOS} />
        <Campo etiqueta="Unidad de compra" id="nuevo-unidad" defaultValue="unidad" onInput={(e) => setUnidad(e.currentTarget.value)} className="w-32" />
      </div>
      {lista.length > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">Ya hay materiales parecidos en la biblioteca. Mira su stock antes de crear otro:</p>
          <ul className="mt-1 flex flex-col gap-1">
            {lista.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2">
                <span>{m.nombre} · {m.stock.length === 0 ? "sin stock registrado" : m.stock.map((s) => `${s.color ? `${s.color}: ` : ""}${numero(s.cantidad)} ${m.unidad}`).join(", ")}</span>
                <Boton variante="suave" onClick={() => alCrear({ id: m.id, nombre: m.nombre, unidadCompra: m.unidad })}>Usar {m.nombre}</Boton>
              </li>
            ))}
          </ul>
          <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={revise} onChange={(e) => setRevise(e.target.checked)} />Revisé la lista: ninguno es el material que necesito</label>
        </div>
      )}
      {error && <Mensaje>{error}</Mensaje>}
      <div className="flex gap-2">
        <Boton disabled={enviando} onClick={crear}>Crear material y agregarlo</Boton>
        <Boton variante="suave" onClick={alCerrar}>Cancelar</Boton>
      </div>
    </div>
  );
}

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
  const [parametros] = useSearchParams();
  const desdeFicha = parametros.get("material");
  const agregado = useRef(false);
  useEffect(() => {
    if (!desdeFicha || agregado.current) return;
    const m = materiales.datos?.find(v => v.id === desdeFicha);
    if (!m) return;
    agregado.current = true;
    const clave = siguienteClave.current++;
    setLineas(ls => [...ls, { clave, materialId:m.id, nombre:m.nombre, unidad:m.unidadCompra, color:"", cantidad:"" }]);
  }, [desdeFicha, materiales.datos]);
  const [creandoMaterial, setCreandoMaterial] = useState(false);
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
        {clave !== "" && encontrados.length === 0 && materiales.datos && !creandoMaterial && (
          <p className="text-sm text-gray-700">No hay ningún material con ese nombre.</p>
        )}
        {!creandoMaterial && <div><Boton variante="suave" onClick={() => setCreandoMaterial(true)}>¿No está en la lista? Crear material nuevo</Boton></div>}
        {creandoMaterial && (
          <MaterialNuevo nombreInicial={busqueda.trim()} alCerrar={() => setCreandoMaterial(false)}
            alCrear={(m) => { setLineas((ls) => [...ls, { clave: siguienteClave.current++, materialId: m.id, nombre: m.nombre, unidad: m.unidadCompra, color: "", cantidad: "" }]); setCreandoMaterial(false); materiales.recargar(); }} />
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
                <AvisoDuplicado materialId={l.materialId} color={l.color} unidad={l.unidad} />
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
