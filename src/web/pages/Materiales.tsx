import { Link } from "react-router-dom";
import { Fragment, useState, type FormEvent } from "react";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { CargaExcelAlmacen } from "../componentes/CargaExcelAlmacen";
import { NuevoMaterial } from "../componentes/NuevoMaterial";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { useSesion } from "../sesion";
import { esUnidadEntera } from "../../domain/unidades";
import { PanelFoto } from "../componentes/PanelFoto";
import { MovimientosStock } from "../componentes/MovimientosStock";
import { normalizarTexto } from "../../domain/texto";
import { estadoStock, urgenciaStock, type EstadoStock } from "../../domain/semaforo-stock";
import { Boton, Campo, Etiqueta, Mensaje } from "../ui";
import { mensajeDe, useCarga } from "../useApi";

/** Mismo plazo que usa el cálculo del requerimiento: un stock de más de 30 días ya no es confiable. */
const DIAS_VIGENTE = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

interface StockFila { color: string | null; cantidad: number; actualizadoEn: string; revision: number }
interface MaterialLista {
  libre?: number;
  id: string; nombre: string; tipo: string; espesorMm: number | null; unidadCompra: string; unidadConsumo: string;
  factorConversion: number; merma: number; stock: StockFila[]; imagenUrl: string | null; ubicacion: string | null;
}

/** Cómo se llama cada tipo y su ícono (cuando el material no tiene foto). */
const GRUPOS: { tipo: string; titulo: string; icono: string }[] = [
  { tipo: "tablero", titulo: "Tableros", icono: "🪵" }, { tipo: "tubo", titulo: "Tubos y perfiles", icono: "📏" },
  { tipo: "perfil", titulo: "Perfiles", icono: "📐" }, { tipo: "melamina", titulo: "Melamina", icono: "🪵" },
  { tipo: "vidrio", titulo: "Vidrios", icono: "🪟" }, { tipo: "acrilico", titulo: "Acrílicos", icono: "◻" },
  { tipo: "accesorio", titulo: "Accesorios", icono: "🔩" }, { tipo: "insumo", titulo: "Insumos", icono: "🧴" }, { tipo: "pintura", titulo: "Pinturas", icono: "🎨" }, { tipo: "electrico", titulo: "Eléctricos", icono: "🔌" },
  { tipo: "embalaje", titulo: "Embalaje", icono: "📦" }, { tipo: "herramienta", titulo: "Herramientas", icono: "🛠️" }, { tipo: "otro", titulo: "Vidrios y otros", icono: "🪟" },
];
const iconoDe = (tipo: string) => GRUPOS.find((g) => g.tipo === tipo)?.icono ?? "📦";

const vencido = (s: StockFila) => Date.now() - new Date(s.actualizadoEn).getTime() > DIAS_VIGENTE * DIA_MS;
const formato = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);

/** Colores del semáforo: borde de la tarjeta, número de stock y aviso escrito (el color nunca va solo). */
const SEMAFORO: Record<EstadoStock, { borde: string; numero: string; aviso: string | null }> = {
  agotado: { borde: "border-t-red-500", numero: "text-red-700", aviso: "Agotado" },
  bajo: { borde: "border-t-amber-400", numero: "text-amber-700", aviso: "Stock bajo" },
  sin_dato: { borde: "border-t-gray-300", numero: "text-gray-900", aviso: null },
  normal: { borde: "border-t-emerald-500", numero: "text-emerald-700", aviso: null },
};

type Panel = "stock" | "ubicacion" | "foto" | "historial";
type Vista = "tarjetas" | "tabla";
type FiltroRapido = "bajo" | "sinUbicacion" | "sinFoto";
const FILTROS: { clave: FiltroRapido; texto: string; cumple: (m: MaterialLista, e: EstadoStock) => boolean }[] = [
  { clave: "bajo", texto: "Bajo mínimo", cumple: (_m, e) => e === "agotado" || e === "bajo" },
  { clave: "sinUbicacion", texto: "Sin ubicación", cumple: (m) => !m.ubicacion },
  { clave: "sinFoto", texto: "Sin foto", cumple: (m) => !m.imagenUrl },
];

/** Cantidad en stock (por color si lo hay) con el color del semáforo. */
function StockBloque({ m, estado }: { m: MaterialLista; estado: EstadoStock }) {
  const sem = SEMAFORO[estado];
  return (
    <div className="flex flex-col">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">En stock</span>
      {m.stock.length === 0
        ? <Etiqueta>Sin dato</Etiqueta>
        : m.stock.map((s) => (
          <span key={s.color ?? "_"} className="flex flex-wrap items-baseline gap-1.5">
            {s.color && <span className="text-sm text-gray-600">{`${s.color}:`}</span>}
            <span className={`text-2xl font-semibold leading-tight ${sem.numero}`}>{formato(s.cantidad)}</span>
            <span className="text-sm text-gray-500">{m.unidadCompra}</span>
            {vencido(s) && <Etiqueta tono="aviso">Desactualizado</Etiqueta>}
          </span>
        ))}
      {m.libre != null && <small>Libre · {formato(m.libre)}</small>}
      {sem.aviso && <span className="mt-0.5"><Etiqueta tono={estado === "agotado" ? "error" : "aviso"}>{sem.aviso}</Etiqueta></span>}
    </div>
  );
}

/** Botón principal «Registrar stock» y menú «⋯» con las acciones menos frecuentes. */
function Acciones({ m, abierto, menuAbierto, alternar, setMenu, editor }: {
  m: MaterialLista; abierto: { id: string; panel: Panel } | null; menuAbierto: string | null;
  alternar: (id: string, panel: Panel) => void; setMenu: (id: string | null) => void; editor: boolean;
}) {
  const enMenu = menuAbierto === m.id;
  const historial = (
    <button type="button" aria-expanded={abierto?.id === m.id && abierto.panel === "historial"} onClick={() => { setMenu(null); alternar(m.id, "historial"); }}
      className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">Historial</button>
  );
  if (!editor) return <div className="flex items-center gap-1">{historial}</div>;
  return (
    <div className="relative flex items-center gap-1">
      <Boton type="button" aria-expanded={abierto?.id === m.id && abierto.panel === "stock"} className="px-3 py-1.5 text-sm"
        onClick={() => { setMenu(null); alternar(m.id, "stock"); }}>Registrar stock</Boton>
      {historial}
      <button type="button" aria-label={`Más acciones de ${m.nombre}`} aria-haspopup="menu" aria-expanded={enMenu} onClick={() => setMenu(enMenu ? null : m.id)}
        className="grid h-9 w-9 place-items-center rounded-md border border-gray-300 bg-white text-lg leading-none text-gray-700 hover:bg-gray-50">⋯</button>
      {enMenu && (
        <div role="menu" aria-label={`Acciones de ${m.nombre}`} className="absolute right-0 top-full z-20 mt-1 flex w-44 flex-col rounded-md border border-gray-200 bg-white py-1 shadow-lg">
          {(["ubicacion", "foto"] as const).map((p) => (
            <button key={p} type="button" role="menuitem" onClick={() => { setMenu(null); alternar(m.id, p); }}
              className="px-3 py-2 text-left text-sm text-gray-800 hover:bg-blue-50">{p === "ubicacion" ? "Editar ubicación" : "Foto"}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function Miniatura({ m, grande }: { m: MaterialLista; grande: boolean }) {
  if (m.imagenUrl) {
    return <ImagenAmpliable src={m.imagenUrl} alt={`Imagen de ${m.nombre}`} className={grande ? "h-full w-full object-contain" : "h-10 w-10 shrink-0 rounded-md border border-gray-200 object-contain"} />;
  }
  return <span aria-hidden="true" className={grande ? "grid h-full w-full place-items-center bg-gray-100 text-5xl" : "grid h-10 w-10 shrink-0 place-items-center rounded-md bg-gray-100 text-xl"}>{iconoDe(m.tipo)}</span>;
}

export function Materiales({ local = false }: { local?: boolean } = {}) {
  const [estadoFiltro, filtrarEstado] = useState<EstadoStock | null>(null);
  const { usuario } = useSesion();
  const { datos, error, cargando, recargar } = useCarga<MaterialLista[]>("/api/materiales");
  /** Qué material tiene abierto su panel y cuál (se abre dentro de su propia tarjeta o fila). */
  const [abierto, setAbierto] = useState<{ id: string; panel: Panel } | null>(null);
  const [menuAbierto, setMenuAbierto] = useState<string | null>(null);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState<string | null>(null);
  const [filtros, setFiltros] = useState<FiltroRapido[]>([]);
  /** Edición rápida. Mantiene ambas vistas del catálogo original. */
  const [vista, setVista] = useState<Vista>(() => (typeof matchMedia === "function" && matchMedia("(min-width: 1024px)").matches ? "tabla" : "tarjetas"));
  const editor = usuario ? puede(usuario.rol, "stock.editar") : false;
  const materiales = (datos ?? []).map((m) => ({ m, estado: estadoStock(m.stock, m.unidadCompra) }))
    .sort((a, b) => urgenciaStock(a.estado) - urgenciaStock(b.estado) || a.m.nombre.localeCompare(b.m.nombre, "es"));
  const cumpleFiltros = ({ m, estado }: { m: MaterialLista; estado: EstadoStock }) =>
    (estadoFiltro === null || estadoFiltro === estado) && normalizarTexto([m.nombre,m.ubicacion,...m.stock.map(s=>s.color)].join(" ")).includes(normalizarTexto(busqueda)) && FILTROS.every((f) => !filtros.includes(f.clave) || f.cumple(m, estado));
  const coinciden = materiales.filter(cumpleFiltros);
  const visibles = coinciden.filter(({ m }) => tipoFiltro === null || m.tipo === tipoFiltro);
  const pestanas = [{ tipo: null as string | null, titulo: "Todos", cantidad: coinciden.length },
    ...GRUPOS.map((g) => ({ tipo: g.tipo as string | null, titulo: g.titulo, cantidad: coinciden.filter(({ m }) => m.tipo === g.tipo).length })).filter((g) => g.cantidad > 0)];
  const elegido = abierto?.panel === "stock" ? materiales.find(({ m }) => m.id === abierto.id)?.m ?? null : null;
  const conUbicacion = abierto?.panel === "ubicacion" ? materiales.find(({ m }) => m.id === abierto.id)?.m ?? null : null;
  const alternar = (id: string, panel: Panel) => { setErrorForm(null); setAbierto((a) => (a?.id === id && a.panel === panel ? null : { id, panel })); };
  const alternarFiltro = (clave: FiltroRapido) => setFiltros((fs) => (fs.includes(clave) ? fs.filter((f) => f !== clave) : [...fs, clave]));

  async function guardarUbicacion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conUbicacion) return;
    const ubicacion = (e.currentTarget.elements.namedItem("ubicacion") as HTMLInputElement).value.trim();
    setErrorForm(null);
    try {
      await api(`/api/materiales/${conUbicacion.id}`, { method: "PATCH", body: JSON.stringify({ ubicacion: ubicacion === "" ? null : ubicacion }) });
      setAbierto(null);
      recargar();
    } catch (err) {
      setErrorForm(mensajeDe(err));
    }
  }

  async function guardarStock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!elegido) return;
    const campos = e.currentTarget.elements;
    const color = (campos.namedItem("color") as HTMLInputElement).value.trim();
    const cantidad = Number((campos.namedItem("cantidad") as HTMLInputElement).value);
    setErrorForm(null);
    if (!Number.isFinite(cantidad) || cantidad < 0) { setErrorForm("La cantidad debe ser un número, 0 o mayor"); return; }
    try {
      // La revisión que se vio al abrir la lista: si otra persona cambió ese saldo mientras tanto, el servidor lo rechaza en vez de pisarlo.
      const visto = elegido.stock.find((s) => normalizarTexto(s.color ?? "") === normalizarTexto(color));
      await api(`/api/materiales/${elegido.id}/stock`, { method: "PUT", body: JSON.stringify({ color: color === "" ? null : color, cantidad, ...(visto ? { revision: visto.revision } : {}) }) });
      setAbierto(null);
      recargar();
    } catch (err) {
      setErrorForm(mensajeDe(err));
      recargar(); // para que el siguiente intento parta del saldo que hay ahora
    }
  }

  /** Formularios de la fila o tarjeta elegida. */
  function paneles(m: MaterialLista) {
    if (abierto?.id !== m.id || (!editor && abierto.panel !== "historial")) return null;
    return (
      <div className="border-t border-blue-100 bg-blue-50/50 px-4 py-3">
        {abierto.panel === "stock" && (
          <form onSubmit={guardarStock} className="flex flex-col gap-3">
            <p className="text-sm font-medium text-gray-800">{`Registrar stock de ${m.nombre}`}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Color" id="color" name="color" placeholder="Negro, Griss, Rovere… (vacío si no aplica)" />
              <Campo etiqueta="Cantidad" id="cantidad" name="cantidad" type="number" min={0} step={esUnidadEntera(m.unidadCompra) ? 1 : "any"} required />
            </div>
            <p className="text-xs text-gray-600">{`Cantidad en ${m.unidadCompra}. Si ya hay stock de ese color, se actualiza (no se suma).`}</p>
            {errorForm && <Mensaje>{errorForm}</Mensaje>}
            <div className="flex gap-2">
              <Boton type="submit">Guardar stock</Boton>
              <Boton type="button" variante="suave" onClick={() => setAbierto(null)}>Cancelar</Boton>
            </div>
          </form>
        )}
        {abierto.panel === "ubicacion" && (
          <form key={m.id} onSubmit={guardarUbicacion} className="flex flex-col gap-3">
            <p className="text-sm font-medium text-gray-800">{`Ubicación de ${m.nombre}`}</p>
            <Campo etiqueta="Ubicación en almacén" id="ubicacion" name="ubicacion" maxLength={120} defaultValue={m.ubicacion ?? ""} placeholder="Estante 3, rack B… (vacío si no aplica)" />
            {errorForm && <Mensaje>{errorForm}</Mensaje>}
            <div className="flex gap-2">
              <Boton type="submit">Guardar ubicación</Boton>
              <Boton type="button" variante="suave" onClick={() => setAbierto(null)}>Cancelar</Boton>
            </div>
          </form>
        )}
        {abierto.panel === "historial" && <MovimientosStock materialId={m.id} unidad={m.unidadCompra} />}
        {abierto.panel === "foto" && <PanelFoto id={m.id} nombre={m.nombre} alGuardar={() => { setAbierto(null); recargar(); }} />}
      </div>
    );
  }

  const acciones = (m: MaterialLista) => local && ["tubo","perfil"].includes(m.tipo) && m.unidadCompra==="m" ? <Link to={"/almacen/retazos/"+m.id}>Ver piezas →</Link> : <Acciones m={m} abierto={abierto} menuAbierto={menuAbierto} alternar={alternar} setMenu={setMenuAbierto} editor={editor} />;
  const ubicacionTexto = (m: MaterialLista) => (m.ubicacion ? <>Ubicación: <span>{m.ubicacion}</span></> : "Sin ubicación");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Almacén</h1>
          <p className="text-sm text-gray-600">{materiales.length > 0 ? `${materiales.length} materiales · stock actual y ubicación` : "Materiales, ubicación y stock."}</p>
        </div>
        {editor && !local && materiales.length > 0 && <Link to="/almacen/conteo" className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50">Conteo físico</Link>}
      </div>

      {materiales.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Filtrar por estado">
        {(["normal","bajo","agotado","sin_dato"] as const).map(e => <button type="button" key={e}
          aria-pressed={estadoFiltro===e} onClick={()=>filtrarEstado(estadoFiltro===e ? null : e)}
          className="flex items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm aria-pressed:border-orange-500 aria-pressed:bg-orange-50">
          <span>{{normal:"Disponibles",bajo:"Nivel bajo",agotado:"Sin existencias",sin_dato:"Sin conteo"}[e]}</span>
          <b className={SEMAFORO[e].numero}>{materiales.filter(x=>x.estado===e).length}</b>
        </button>)}
      </div>}
      {editor && (
        <div className="grid gap-3 md:grid-cols-2">
          {local ? <Link to="/almacen/importaciones" className="rounded-xl border bg-white p-4">Importar Excel y revisar diferencias →</Link> : <CargaExcelAlmacen alAplicar={recargar} />}
          <NuevoMaterial alCrear={recargar} />
        </div>
      )}

      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && materiales.length === 0 && <p className="text-gray-600">Todavía no hay materiales.{editor ? " Sube el Excel de Almacén o agrega uno a mano." : ""}</p>}

      {materiales.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" aria-label="Buscar material" placeholder="Material, ubicación o color…" defaultValue="" onInput={(e) => setBusqueda(e.currentTarget.value)}
              className="w-full max-w-xs rounded-md border border-gray-300 px-3 py-2 text-sm" />
            <div className="flex flex-wrap gap-1.5">
              {FILTROS.map((f) => (
                <button key={f.clave} type="button" aria-pressed={filtros.includes(f.clave)} onClick={() => alternarFiltro(f.clave)}
                  className={`rounded-full border px-3 py-1 text-sm ${filtros.includes(f.clave) ? "border-blue-600 bg-blue-600 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`}>{f.texto}</button>
              ))}
            </div>
            <div role="group" aria-label="Vista" className="ml-auto flex rounded-md border border-gray-300 bg-white p-0.5 text-sm">
              {([["tarjetas", "Tarjetas"], ["tabla", "Tabla"]] as const).map(([v, texto]) => (
                <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)}
                  className={`rounded px-3 py-1 font-medium ${vista === v ? "bg-blue-600 text-white" : "text-gray-700 hover:bg-gray-50"}`}>{texto}</button>
              ))}
            </div>
          </div>

          <div role="tablist" aria-label="Tipo de material" className="flex gap-1 overflow-x-auto border-b border-gray-200">
            {pestanas.map((g) => (
              <button key={g.tipo ?? "todos"} type="button" role="tab" aria-selected={tipoFiltro === g.tipo} onClick={() => setTipoFiltro(g.tipo)}
                className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${tipoFiltro === g.tipo ? "border-blue-600 text-blue-700" : "border-transparent text-gray-600 hover:text-gray-900"}`}>
                {g.titulo} <span className="text-xs text-gray-400">{g.cantidad}</span>
              </button>
            ))}
          </div>

          {visibles.length === 0 && <p className="text-sm text-gray-600">Ningún material coincide con la búsqueda.</p>}

          {visibles.length > 0 && vista === "tarjetas" && (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibles.map(({ m, estado }) => (
                <li key={m.id} className={`flex flex-col rounded-lg border border-t-4 border-gray-200 bg-white shadow-sm ${SEMAFORO[estado].borde} ${abierto?.id === m.id ? "sm:col-span-2" : ""}`}>
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-t-sm bg-gray-50"><Miniatura m={m} grande /></div>
                  <div className="flex flex-1 flex-col gap-3 p-3">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">{m.nombre}</p>
                      <p className="text-xs text-gray-500">{ubicacionTexto(m)}</p>
                    </div>
                    <StockBloque m={m} estado={estado} />
                    <div className="mt-auto">{acciones(m)}</div>
                  </div>
                  {paneles(m)}
                </li>
              ))}
            </ul>
          )}

          {visibles.length > 0 && vista === "tabla" && (
            <table className="w-full border-collapse rounded-lg border border-gray-200 bg-white text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-100 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <th scope="col" className="px-3 py-2.5">Material</th>
                  <th scope="col" className="hidden px-3 py-2.5 sm:table-cell">Ubicación</th>
                  <th scope="col" className="px-3 py-2.5">En stock</th>
                  <th scope="col" className="px-3 py-2.5"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {visibles.map(({ m, estado }) => (
                  <Fragment key={m.id}>
                    <tr className={`border-b border-l-4 border-gray-100 align-middle ${SEMAFORO[estado].borde.replace("border-t-", "border-l-")}`}>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-3"><Miniatura m={m} grande={false} /><span className="font-medium text-gray-900">{m.nombre}</span></div>
                      </td>
                      <td className="hidden px-3 py-2 text-gray-600 sm:table-cell">{ubicacionTexto(m)}</td>
                      <td className="px-3 py-2"><StockBloque m={m} estado={estado} /></td>
                      <td className="px-3 py-2">{acciones(m)}</td>
                    </tr>
                    {abierto?.id === m.id && <tr><td colSpan={4} className="p-0">{paneles(m)}</td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
