import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { useSesion } from "../sesion";
import { SubirArchivo } from "../componentes/SubirArchivo";
import { Boton, Campo, Mensaje, Tarjeta } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import { ETIQUETA_VERSION, type VersionResumen } from "./Modelos";

interface PiezaDato {
  id?: string; nombre: string; area: "melamina" | "metal" | "tercero"; materialId: string | null; cantidadPorUnidad: number;
  consumoPorUnidad: number | null; claveColor: string | null; largoMm: number | null; anchoMm: number | null;
  respetarVeta: boolean; cantoL1: string | null; cantoL2: string | null; cantoA1: string | null; cantoA2: string | null;
}
interface AccesorioDato { id?: string; materialId: string; cantidadPorUnidad: number; area: "melamina" | "metal"; claveColor: string | null }
interface ModeloDetalle { id: string; codigo: string; nombre: string; nivel: string | null; categoria: string; imagenUrl: string | null; versiones: VersionResumen[] }
interface VersionDetalle extends VersionResumen { piezas: PiezaDato[]; accesorios: AccesorioDato[]; planoUrl: string | null; planoTipo: string | null }
interface MaterialMin { id: string; nombre: string }

const AREAS = [["melamina", "Melamina"], ["metal", "Metal"], ["tercero", "Tercero"]] as const;
const COLORES = [["", "Sin color"], ["melamina", "Melamina"], ["canto", "Canto"], ["metal", "Metal"], ["regaton", "Regatón"], ["asiento", "Asiento"]] as const;
const CANTOS = [["", "Sin canto"], ["delgado", "Delgado"], ["grueso", "Grueso"]] as const;

const entrada = "w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900";
function Par({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">{etiqueta}{children}</label>;
}
const opciones = (lista: readonly (readonly [string, string])[]) => lista.map(([v, t]) => <option key={v} value={v}>{t}</option>);
const nombreMaterial = (materiales: MaterialMin[], id: string | null) => (id ? materiales.find((m) => m.id === id)?.nombre ?? id : "—");

const texto = (fila: Element, n: string) => (fila.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${n}"]`)?.value ?? "").trim();
const numero = (fila: Element, n: string) => { const t = texto(fila, n); return t === "" ? undefined : Number(t); };
const opcional = (fila: Element, n: string) => texto(fila, n) || undefined;

function FilaPieza({ pieza, materiales, quitar }: { pieza: Partial<PiezaDato>; materiales: MaterialMin[]; quitar: () => void }) {
  return (
    <div data-pieza className="grid gap-2 rounded-xl border border-gray-200 p-3 sm:grid-cols-2 lg:grid-cols-4">
      <Par etiqueta="Nombre de la pieza"><input name="nombre" className={entrada} defaultValue={pieza.nombre ?? ""} required /></Par>
      <Par etiqueta="Área"><select name="area" className={entrada} defaultValue={pieza.area ?? "melamina"}>{opciones(AREAS)}</select></Par>
      <Par etiqueta="Material">
        <select name="materialId" className={entrada} defaultValue={pieza.materialId ?? ""}>
          <option value="">—</option>
          {materiales.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </select>
      </Par>
      <Par etiqueta="Cantidad por unidad"><input name="cantidadPorUnidad" type="number" min={1} step={1} className={entrada} defaultValue={pieza.cantidadPorUnidad ?? 1} /></Par>
      <Par etiqueta="Largo (mm)"><input name="largoMm" type="number" min={1} className={entrada} defaultValue={pieza.largoMm ?? ""} /></Par>
      <Par etiqueta="Ancho (mm)"><input name="anchoMm" type="number" min={1} className={entrada} defaultValue={pieza.anchoMm ?? ""} /></Par>
      <Par etiqueta="Consumo estimado (opcional en metal)"><input name="consumoPorUnidad" type="number" min={0} step="any" className={entrada} defaultValue={pieza.consumoPorUnidad ?? ""} /></Par>
      <Par etiqueta="Clave de color"><select name="claveColor" className={entrada} defaultValue={pieza.claveColor ?? ""}>{opciones(COLORES)}</select></Par>
      {(["cantoL1", "cantoL2", "cantoA1", "cantoA2"] as const).map((c) => (
        <Par key={c} etiqueta={`Canto ${c.slice(5)} (${c[5] === "L" ? "largo" : "ancho"})`}>
          <select name={c} className={entrada} defaultValue={pieza[c] ?? ""}>{opciones(CANTOS)}</select>
        </Par>
      ))}
      <label className="flex items-center gap-2 text-sm"><input name="respetarVeta" type="checkbox" defaultChecked={pieza.respetarVeta ?? false} /> Respetar veta</label>
      <div className="flex items-end"><Boton type="button" variante="suave" onClick={quitar}>Quitar pieza</Boton></div>
    </div>
  );
}

function FilaAccesorio({ a, materiales, quitar }: { a: Partial<AccesorioDato>; materiales: MaterialMin[]; quitar: () => void }) {
  return (
    <div data-accesorio className="grid gap-2 rounded-xl border border-gray-200 p-3 sm:grid-cols-2 lg:grid-cols-5">
      <Par etiqueta="Material del accesorio">
        <select name="materialId" className={entrada} defaultValue={a.materialId ?? ""}>
          <option value="">—</option>
          {materiales.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </select>
      </Par>
      <Par etiqueta="Cantidad del accesorio"><input name="cantidadPorUnidad" type="number" min={0} step="any" className={entrada} defaultValue={a.cantidadPorUnidad ?? 1} /></Par>
      <Par etiqueta="Área del accesorio"><select name="area" className={entrada} defaultValue={a.area ?? "metal"}>{opciones(AREAS.filter(([v]) => v !== "tercero"))}</select></Par>
      <Par etiqueta="Color del accesorio"><select name="claveColor" className={entrada} defaultValue={a.claveColor ?? ""}>{opciones(COLORES)}</select></Par>
      <div className="flex items-end"><Boton type="button" variante="suave" onClick={quitar}>Quitar accesorio</Boton></div>
    </div>
  );
}

let contador = 0;
const nuevaClave = () => `n${++contador}`;

function EditorDespiece({ version, materiales, alGuardar }: { version: VersionDetalle; materiales: MaterialMin[]; alGuardar: () => void }) {
  const [piezas, setPiezas] = useState(() => version.piezas.map((p) => ({ clave: p.id ?? nuevaClave(), datos: p as Partial<PiezaDato> })));
  const [accesorios, setAccesorios] = useState(() => version.accesorios.map((a) => ({ clave: a.id ?? nuevaClave(), datos: a as Partial<AccesorioDato> })));
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setError(null); setAviso(null);
    const cuerpo = {
      piezas: [...form.querySelectorAll("[data-pieza]")].map((f) => ({
        nombre: texto(f, "nombre"), area: texto(f, "area"), materialId: opcional(f, "materialId"),
        cantidadPorUnidad: numero(f, "cantidadPorUnidad") ?? 1, largoMm: numero(f, "largoMm"), anchoMm: numero(f, "anchoMm"),
        consumoPorUnidad: numero(f, "consumoPorUnidad"), claveColor: opcional(f, "claveColor"),
        respetarVeta: f.querySelector<HTMLInputElement>('[name="respetarVeta"]')?.checked ?? false,
        cantoL1: opcional(f, "cantoL1"), cantoL2: opcional(f, "cantoL2"), cantoA1: opcional(f, "cantoA1"), cantoA2: opcional(f, "cantoA2"),
      })),
      accesorios: [...form.querySelectorAll("[data-accesorio]")].map((f) => ({
        materialId: texto(f, "materialId"), cantidadPorUnidad: numero(f, "cantidadPorUnidad") ?? 1, area: texto(f, "area"), claveColor: opcional(f, "claveColor"),
      })),
    };
    try {
      await api(`/api/versiones/${version.id}/despiece`, { method: "PUT", body: JSON.stringify(cuerpo) });
      setAviso("Despiece guardado");
      alGuardar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4">
      <section className="flex flex-col gap-3" aria-label="Piezas">
        <h2 className="text-lg font-semibold">Piezas</h2>
        {piezas.map((p) => <FilaPieza key={p.clave} pieza={p.datos} materiales={materiales} quitar={() => setPiezas((l) => l.filter((x) => x.clave !== p.clave))} />)}
        <div><Boton type="button" variante="suave" onClick={() => setPiezas((l) => [...l, { clave: nuevaClave(), datos: {} }])}>Agregar pieza</Boton></div>
      </section>
      <section className="flex flex-col gap-3" aria-label="Accesorios">
        <h2 className="text-lg font-semibold">Accesorios</h2>
        {accesorios.map((a) => <FilaAccesorio key={a.clave} a={a.datos} materiales={materiales} quitar={() => setAccesorios((l) => l.filter((x) => x.clave !== a.clave))} />)}
        <div><Boton type="button" variante="suave" onClick={() => setAccesorios((l) => [...l, { clave: nuevaClave(), datos: {} }])}>Agregar accesorio</Boton></div>
      </section>
      {error && <Mensaje>{error}</Mensaje>}
      {aviso && <Mensaje tono="aviso">{aviso}</Mensaje>}
      <div><Boton type="submit">Guardar despiece</Boton></div>
    </form>
  );
}

function LecturaDespiece({ version, materiales }: { version: VersionDetalle; materiales: MaterialMin[] }) {
  if (version.piezas.length === 0 && version.accesorios.length === 0) return <p className="text-gray-600">Esta versión todavía no tiene piezas.</p>;
  return (
    <div className="flex flex-col gap-4">
      <ul className="eo-piezas" aria-label="Piezas">
        {version.piezas.map((p) => (
          <li key={p.id} className="rounded-xl border border-gray-200 p-3">
            <p className="font-medium">{p.nombre}</p>
            <p className="text-sm text-gray-600">
              {AREAS.find(([v]) => v === p.area)![1]} · {nombreMaterial(materiales, p.materialId)} · {p.cantidadPorUnidad} por unidad
              {p.largoMm && p.anchoMm ? ` · ${p.largoMm}×${p.anchoMm} mm` : ""}
              {p.consumoPorUnidad !== null ? ` · consumo ${p.consumoPorUnidad}` : " · sin consumo estimado"}
            </p>
          </li>
        ))}
      </ul>
      {version.accesorios.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Accesorios">
          {version.accesorios.map((a) => (
            <li key={a.id} className="rounded-xl border border-gray-200 p-3 text-sm">{nombreMaterial(materiales, a.materialId)} · {a.cantidadPorUnidad} por unidad</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Modelo() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const modelo = useCarga<ModeloDetalle>(`/api/modelos/${id}`);
  const materiales = useCarga<MaterialMin[]>("/api/materiales");
  const [lote, cambiarLote] = useState("1");
  const unidades = Number(lote);
  const [elegida, setElegida] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const irA = useNavigate();

  const ordenadas = [...(modelo.datos?.versiones ?? [])].sort((a, b) => a.numero - b.numero);
  const versionId = elegida ?? ordenadas[ordenadas.length - 1]?.id ?? null;
  const version = useCarga<VersionDetalle>(versionId ? `/api/versiones/${versionId}` : null);
  const editor = usuario ? puede(usuario.rol, "biblioteca.editar") : false;

  async function accion(ruta: string, despues?: (r: { id?: string }) => void) {
    setError(null);
    try {
      const r = await api<{ id?: string }>(ruta, { method: "POST", body: "{}" });
      despues?.(r);
      modelo.recargar(); version.recargar();
    } catch (e) {
      setError(mensajeDe(e));
    }
  }

  async function clonar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const campos = e.currentTarget.elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement).value.trim();
    try {
      const r = await api<{ id: string }>(`/api/modelos/${id}/clonar`, { method: "POST", body: JSON.stringify({ codigo: leer("codigo"), nombre: leer("nombre") }) });
      setElegida(null);
      irA(`/modelos/${r.id}`);
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  if (modelo.error) return <div className="flex flex-col gap-3"><Mensaje>{modelo.error}</Mensaje><Link className="underline" to="/modelos">Volver a modelos</Link></div>;
  if (!modelo.datos) return <p className="text-gray-600">Cargando…</p>;
  const m = modelo.datos;
  const v = version.datos && version.datos.id === versionId ? version.datos : null;
  const mats = materiales.datos ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Link className="text-sm underline" to="/modelos">← Modelos</Link>
      <div>
        <h1 className="text-2xl font-bold">{m.nombre}</h1>
        <p className="text-gray-600">{m.codigo} · {m.categoria}</p>
      </div>

      <Tarjeta>
        <div className="flex flex-wrap items-start gap-4">
          {m.imagenUrl
            ? <ImagenAmpliable src={m.imagenUrl} alt={`Foto de ${m.nombre}`} className="h-32 w-32 rounded-xl border border-gray-200 object-cover" />
            : <div className="grid h-32 w-32 place-items-center rounded-xl border border-dashed border-gray-300 text-center text-xs text-gray-500">Sin foto referencial</div>}
          {v && <div className="eo-lote">
            <div><small>DESPIECE · V{v.numero} · {ETIQUETA_VERSION[v.estado].toUpperCase()}</small>
              <label>Unidades del lote<input type="number" min="1" max="100000" inputMode="numeric" value={lote} onInput={e=>cambiarLote(e.currentTarget.value)}/></label>
            </div>
            {Number.isInteger(unidades)&&unidades>0&&unidades<=100000 ?
              <output><strong>{v.piezas.reduce((n,p)=>n+p.cantidadPorUnidad,0)*unidades} piezas</strong>
              <strong>{v.accesorios.reduce((n,a)=>n+a.cantidadPorUnidad,0)*unidades} accesorios</strong>
              <small>Simulación sobre la versión guardada. Sin reservas de stock.</small></output>
              : <p role="alert">Ingresa entre 1 y 100 000 unidades enteras.</p>}
          </div>}
          {editor && (
            <SubirArchivo etiqueta="Foto del mueble" tipos="imagen"
              alSubir={async (archivoId) => { await api(`/api/modelos/${m.id}/imagen`, { method: "PUT", body: JSON.stringify({ archivoId }) }); modelo.recargar(); }} />
          )}
        </div>
      </Tarjeta>

      <Tarjeta>
        <div className="flex flex-wrap items-end gap-3">
          {ordenadas.length > 0 && (
            <div className="flex flex-col gap-1">
              <label htmlFor="version" className="text-sm font-medium text-gray-700">Versión</label>
              <select id="version" value={versionId ?? ""} onChange={(e) => setElegida(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-base">
                {ordenadas.map((o) => <option key={o.id} value={o.id}>{`v${o.numero} · ${ETIQUETA_VERSION[o.estado]}`}</option>)}
              </select>
            </div>
          )}
          {editor && <Boton variante="suave" onClick={() => void accion(`/api/modelos/${m.id}/versiones`, (r) => r.id && setElegida(r.id))}>Nueva versión</Boton>}
          {editor && v?.estado === "borrador" && <Boton onClick={() => void accion(`/api/versiones/${v.id}/validar`)}>Validar versión</Boton>}
          {editor && v?.estado === "validada" && <Boton variante="peligro" onClick={() => void accion(`/api/versiones/${v.id}/obsoleta`)}>Marcar como obsoleta</Boton>}
        </div>
        {editor && v?.estado === "borrador" && <p className="mt-2 text-sm text-gray-600">Guarda el despiece antes de validar. Una versión validada ya no se edita: se crea una versión nueva.</p>}
      </Tarjeta>

      {editor && (
        <Tarjeta>
          <form onSubmit={(e) => void clonar(e)} className="flex flex-wrap items-end gap-3">
            <Campo etiqueta="Código del modelo nuevo" id="clon-codigo" name="codigo" required />
            <Campo etiqueta="Nombre del modelo nuevo" id="clon-nombre" name="nombre" required />
            <Boton type="submit" variante="suave">Clonar modelo</Boton>
          </form>
          <p className="mt-2 text-sm text-gray-600">Copia el despiece de este modelo a uno nuevo en borrador, para ajustar las medidas.</p>
        </Tarjeta>
      )}

      {v && (v.planoUrl || (editor && v.estado === "borrador")) && (
        <Tarjeta>
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <p className="text-sm font-medium">Plano de la versión</p>
              {v.planoUrl
                ? <a className="text-blue-700 hover:underline" href={v.planoUrl} target="_blank" rel="noreferrer">{v.planoTipo === "application/pdf" ? "Ver plano (PDF)" : "Ver plano (imagen)"}</a>
                : <p className="text-sm text-gray-600">Todavía no hay plano.</p>}
            </div>
            {editor && v.estado === "borrador" && (
              <SubirArchivo etiqueta="Subir plano (PDF o imagen)" tipos="plano"
                alSubir={async (archivoId) => { await api(`/api/versiones/${v.id}/plano`, { method: "PUT", body: JSON.stringify({ archivoId }) }); version.recargar(); }} />
            )}
          </div>
        </Tarjeta>
      )}

      {error && <Mensaje>{error}</Mensaje>}
      {ordenadas.length === 0 && <p className="text-gray-600">Este modelo todavía no tiene versiones.{editor ? " Crea la primera con «Nueva versión»." : ""}</p>}
      {version.error && <Mensaje>{version.error}</Mensaje>}
      {v && (v.estado === "borrador" && editor
        ? <EditorDespiece key={v.id} version={v} materiales={mats} alGuardar={() => version.recargar()} />
        : <LecturaDespiece version={v} materiales={mats} />)}
    </div>
  );
}
