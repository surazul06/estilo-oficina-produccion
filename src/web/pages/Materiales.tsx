import { useState, type FormEvent } from "react";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { CargaExcelAlmacen } from "../componentes/CargaExcelAlmacen";
import { NuevoMaterial } from "../componentes/NuevoMaterial";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { useSesion } from "../sesion";
import { esUnidadEntera } from "../../domain/unidades";
import { SubirArchivo } from "../componentes/SubirArchivo";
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

export function Materiales() {
  const { usuario } = useSesion();
  const { datos, error, cargando, recargar } = useCarga<MaterialLista[]>("/api/materiales");
  const [registrando, setRegistrando] = useState<string | null>(null);
  const [ubicando, setUbicando] = useState<string | null>(null);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState<string | null>(null);
  const editor = usuario ? puede(usuario.rol, "stock.editar") : false;
  const materiales = [...(datos ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const visibles = materiales.filter((m) => (tipoFiltro === null || m.tipo === tipoFiltro) && normalizarTexto(m.nombre).includes(normalizarTexto(busqueda)));
  const grupos = GRUPOS.map((g) => ({ ...g, items: visibles.filter((m) => m.tipo === g.tipo) })).filter((g) => g.items.length > 0);
  const tiposPresentes = GRUPOS.filter((g) => materiales.some((m) => m.tipo === g.tipo));
  const elegido = materiales.find((m) => m.id === registrando) ?? null;
  const conUbicacion = materiales.find((m) => m.id === ubicando) ?? null;

  async function guardarUbicacion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conUbicacion) return;
    const ubicacion = (e.currentTarget.elements.namedItem("ubicacion") as HTMLInputElement).value.trim();
    setErrorForm(null);
    try {
      await api(`/api/materiales/${conUbicacion.id}`, { method: "PATCH", body: JSON.stringify({ ubicacion: ubicacion === "" ? null : ubicacion }) });
      setUbicando(null);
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
      setRegistrando(null);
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
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" aria-label="Buscar material" placeholder="Buscar material…" defaultValue="" onInput={(e) => setBusqueda(e.currentTarget.value)}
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
              <h2 className="border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{`${g.titulo} · ${g.items.length}`}</h2>
              <ul className="divide-y divide-gray-100">
                {g.items.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                    <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:flex-1">
                      {m.imagenUrl
                        ? <ImagenAmpliable src={m.imagenUrl} alt={`Imagen de ${m.nombre}`} className="h-11 w-11 shrink-0 rounded-md border border-gray-200 object-cover" />
                        : <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-gray-100 text-xs font-semibold text-gray-400">{iniciales(m.nombre)}</span>}
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900">{m.nombre}</p>
                        <p className="text-xs text-gray-500">{m.unidadCompra}{m.ubicacion ? <> · <span>{m.ubicacion}</span></> : null}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      {m.stock.length === 0
                        ? <Etiqueta>Sin dato</Etiqueta>
                        : m.stock.map((s) => (
                          <span key={s.color ?? "_"} className="flex items-center gap-1.5">
                            <span className="text-gray-600">{s.color ? `${s.color}:` : ""}</span>
                            <span className="text-base font-semibold text-gray-900">{formato(s.cantidad)}</span>
                            {vencido(s) && <Etiqueta tono="aviso">Desactualizado</Etiqueta>}
                          </span>
                        ))}
                    </div>
                    {editor && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Boton variante="suave" onClick={() => { setRegistrando(m.id); setUbicando(null); setErrorForm(null); }}>Registrar stock</Boton>
                        <Boton variante="suave" onClick={() => { setUbicando(m.id); setRegistrando(null); setErrorForm(null); }}>Editar ubicación</Boton>
                        <details className="text-xs text-gray-600">
                          <summary className="cursor-pointer px-1 py-1.5">Foto</summary>
                          <SubirArchivo etiqueta={`Foto de ${m.nombre}`} tipos="imagen" id={`foto-${m.id}`}
                            alSubir={async (archivoId) => { await api(`/api/materiales/${m.id}/imagen`, { method: "PUT", body: JSON.stringify({ archivoId }) }); recargar(); }} />
                        </details>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {conUbicacion && (
        <Tarjeta>
          <form key={conUbicacion.id} onSubmit={guardarUbicacion} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{`Ubicación de ${conUbicacion.nombre}`}</h2>
            <Campo etiqueta="Ubicación en almacén" id="ubicacion" name="ubicacion" maxLength={120} defaultValue={conUbicacion.ubicacion ?? ""} placeholder="Estante 3, rack B… (vacío si no aplica)" />
            {errorForm && <Mensaje>{errorForm}</Mensaje>}
            <div className="flex gap-2">
              <Boton type="submit">Guardar ubicación</Boton>
              <Boton type="button" variante="suave" onClick={() => setUbicando(null)}>Cancelar</Boton>
            </div>
          </form>
        </Tarjeta>
      )}

      {elegido && (
        <Tarjeta>
          <form onSubmit={guardarStock} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{`Registrar stock de ${elegido.nombre}`}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Color" id="color" name="color" placeholder="Negro, Griss, Rovere… (vacío si no aplica)" />
              <Campo etiqueta="Cantidad" id="cantidad" name="cantidad" type="number" min={0} step={esUnidadEntera(elegido.unidadCompra) ? 1 : "any"} required />
            </div>
            <p className="text-xs text-gray-600">{`Cantidad en ${elegido.unidadCompra}. Si ya hay stock de ese color, se actualiza (no se suma).`}</p>
            {errorForm && <Mensaje>{errorForm}</Mensaje>}
            <div className="flex gap-2">
              <Boton type="submit">Guardar stock</Boton>
              <Boton type="button" variante="suave" onClick={() => setRegistrando(null)}>Cancelar</Boton>
            </div>
          </form>
        </Tarjeta>
      )}
    </div>
  );
}
