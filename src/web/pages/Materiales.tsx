import { useState, type FormEvent } from "react";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { CargaExcelAlmacen } from "../componentes/CargaExcelAlmacen";
import { NuevoMaterial } from "../componentes/NuevoMaterial";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { useSesion } from "../sesion";
import { esUnidadEntera } from "../../domain/unidades";
import { PanelFoto } from "../componentes/PanelFoto";
import { normalizarTexto } from "../../domain/texto";
import { Boton, Campo, Etiqueta, Mensaje, Tarjeta } from "../ui";
import { mensajeDe, useCarga } from "../useApi";

/** Mismo plazo que usa el cálculo del requerimiento: un stock de más de 30 días ya no es confiable. */
const DIAS_VIGENTE = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

interface StockFila { color: string | null; cantidad: number; actualizadoEn: string }
interface MaterialLista {
  id: string; nombre: string; tipo: string; espesorMm: number | null; unidadCompra: string; unidadConsumo: string;
  factorConversion: number; merma: number; stock: StockFila[]; imagenUrl: string | null; ubicacion: string | null;
}

/** Cómo se llama cada tipo en la lista, y en qué orden salen los grupos. */
const GRUPOS: { tipo: string; titulo: string }[] = [
  { tipo: "tablero", titulo: "Tableros" }, { tipo: "tubo", titulo: "Tubos y perfiles" },
  { tipo: "accesorio", titulo: "Accesorios" }, { tipo: "insumo", titulo: "Insumos" }, { tipo: "pintura", titulo: "Pinturas" }, { tipo: "electrico", titulo: "Eléctricos" },
  { tipo: "embalaje", titulo: "Embalaje" }, { tipo: "herramienta", titulo: "Herramientas" }, { tipo: "otro", titulo: "Vidrios y otros" },
];
const iniciales = (nombre: string) => nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

const vencido = (s: StockFila) => Date.now() - new Date(s.actualizadoEn).getTime() > DIAS_VIGENTE * DIA_MS;
const formato = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);

/** Acción discreta de una fila: texto azul sin borde, se marca cuando su panel está abierto. */
function Accion({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-expanded={activo} onClick={onClick}
      className={`rounded-md px-2.5 py-1.5 text-sm font-medium ${activo ? "bg-blue-100 text-blue-800" : "text-blue-700 hover:bg-blue-50"}`}>{children}</button>
  );
}

export function Materiales() {
  const { usuario } = useSesion();
  const { datos, error, cargando, recargar } = useCarga<MaterialLista[]>("/api/materiales");
  /** Qué fila tiene abierto su panel y cuál (se abre dentro de la propia fila, no al final de la página). */
  const [abierto, setAbierto] = useState<{ id: string; panel: "stock" | "ubicacion" | "foto" } | null>(null);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState<string | null>(null);
  const editor = usuario ? puede(usuario.rol, "stock.editar") : false;
  const materiales = [...(datos ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const [saldo, cambiarSaldo] = useState("");
  const [galeria, mostrarGaleria] = useState(false);
  const estado = (m: MaterialLista) => !m.stock.length ? "Sin conteo" : m.stock.every(s=>s.cantidad===0) ? "Agotados" : "Con stock";
  const visibles = materiales.filter(m=>(!saldo || estado(m)===saldo) && (!tipoFiltro || m.tipo===tipoFiltro)
    && normalizarTexto([m.nombre,m.ubicacion,...m.stock.map(s=>s.color)].join(" ")).includes(normalizarTexto(busqueda)));
  const grupos = GRUPOS.map((g) => ({ ...g, items: visibles.filter((m) => m.tipo === g.tipo) })).filter((g) => g.items.length > 0);
  const tiposPresentes = GRUPOS.filter((g) => materiales.some((m) => m.tipo === g.tipo));
  const elegido = abierto?.panel === "stock" ? materiales.find((m) => m.id === abierto.id) ?? null : null;
  const conUbicacion = abierto?.panel === "ubicacion" ? materiales.find((m) => m.id === abierto.id) ?? null : null;
  const alternar = (id: string, panel: "stock" | "ubicacion" | "foto") => { setErrorForm(null); setAbierto((a) => (a?.id === id && a.panel === panel ? null : { id, panel })); };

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
      await api(`/api/materiales/${elegido.id}/stock`, { method: "PUT", body: JSON.stringify({ color: color === "" ? null : color, cantidad }) });
      setAbierto(null);
      recargar();
    } catch (err) {
      setErrorForm(mensajeDe(err));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Almacén</h1>
          <p className="text-sm text-gray-600">{materiales.length > 0 ? `${materiales.length} materiales · stock actual y ubicación` : "Materiales, ubicación y stock."}</p>
        </div>
      </div>

      {editor && (
        <div className="grid gap-3 md:grid-cols-2">
          <CargaExcelAlmacen alAplicar={recargar} />
          <NuevoMaterial alCrear={recargar} />
        </div>
      )}

      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && materiales.length === 0 && <p className="text-gray-600">Todavía no hay materiales.{editor ? " Sube el Excel de Almacén o agrega uno a mano." : ""}</p>}

      {materiales.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="eo-proceso eo-stock" role="group" aria-label="Existencias">
            {["","Con stock","Agotados","Sin conteo"].map(e=><button key={e} aria-pressed={e===saldo} onClick={()=>cambiarSaldo(e)}>
              <span>{e||"Catálogo"}</span><strong>{materiales.filter(m=>!e||estado(m)===e).length}</strong>
            </button>)}
          </div>
          <div className="eo-selector" role="group" aria-label="Vista de almacén">
            <button aria-pressed={!galeria} onClick={()=>mostrarGaleria(false)}>Lista</button>
            <button aria-pressed={galeria} onClick={()=>mostrarGaleria(true)}>Galería</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" aria-label="Buscar material" placeholder="Material, color o ubicación" defaultValue="" onInput={(e) => setBusqueda(e.currentTarget.value)}
              className="w-full max-w-xs rounded-md border border-gray-300 px-3 py-2 text-sm" />
            <div className="flex flex-wrap gap-1.5">
              {[{ tipo: null, titulo: "Todos" }, ...tiposPresentes].map((g) => (
                <button key={g.tipo ?? "todos"} type="button" aria-pressed={tipoFiltro === g.tipo} onClick={() => setTipoFiltro(g.tipo)}
                  className={`rounded-full border px-3 py-1 text-sm ${tipoFiltro === g.tipo ? "border-blue-600 bg-blue-600 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`}>{g.titulo}</button>
              ))}
            </div>
          </div>

          {grupos.length === 0 && <p className="text-sm text-gray-600">Ningún material coincide con la búsqueda.</p>}
          {grupos.map((g) => (
            <section key={g.tipo} aria-label={g.titulo} className="overflow-hidden rounded-lg border border-gray-200 bg-white">
              <h2 className="border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{`${g.titulo} — ${g.items.length} ${g.items.length === 1 ? "material" : "materiales"}`}</h2>
              <ul className={galeria ? "eo-galeria" : "divide-y divide-gray-100 eo-lista"}>
                {g.items.map((m) => (
                  <li key={m.id}>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                      <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                        {m.imagenUrl
                          ? <ImagenAmpliable src={m.imagenUrl} alt={`Imagen de ${m.nombre}`} className="h-11 w-11 shrink-0 rounded-md border border-gray-200 object-cover" />
                          : <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-gray-100 text-xs font-semibold text-gray-400">{iniciales(m.nombre)}</span>}
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900">{m.nombre}</p>
                          <p className="text-xs text-gray-500">{m.ubicacion ? <>Ubicación: <span>{m.ubicacion}</span></> : "Sin ubicación"}</p>
                        </div>
                      </div>
                      <div className="flex min-w-24 flex-col sm:items-end">
                        <span className="sr-only">En stock</span>
                        {m.stock.length === 0
                          ? <Etiqueta>Sin dato</Etiqueta>
                          : (
                            <div className="flex flex-col sm:items-end">
                              {m.stock.map((s) => (
                                <span key={s.color ?? "_"} className="flex flex-wrap items-baseline gap-1.5">
                                  {s.color && <span className="text-sm text-gray-600">{`${s.color}:`}</span>}
                                  <span className="text-xl font-semibold leading-tight text-gray-900">{formato(s.cantidad)}</span>
                                  <span className="text-sm text-gray-500">{m.unidadCompra}</span>
                                  {vencido(s) && <Etiqueta tono="aviso">Desactualizado</Etiqueta>}
                                </span>
                              ))}
                            </div>
                          )}
                      </div>
                      {editor && (
                        <div className="flex flex-wrap items-center gap-0.5">
                          <Accion activo={abierto?.id === m.id && abierto.panel === "stock"} onClick={() => alternar(m.id, "stock")}>Registrar stock</Accion>
                          <Accion activo={abierto?.id === m.id && abierto.panel === "ubicacion"} onClick={() => alternar(m.id, "ubicacion")}>Editar ubicación</Accion>
                          <Accion activo={abierto?.id === m.id && abierto.panel === "foto"} onClick={() => alternar(m.id, "foto")}>Foto</Accion>
                        </div>
                      )}
                    </div>
                    {editor && abierto?.id === m.id && (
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
                        {abierto.panel === "foto" && <PanelFoto id={m.id} nombre={m.nombre} alGuardar={() => { setAbierto(null); recargar(); }} />}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
