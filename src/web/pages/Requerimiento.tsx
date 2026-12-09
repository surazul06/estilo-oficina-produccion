import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { nombreDeTipo } from "../../domain/tipo-mueble";
import { SubirArchivo } from "../componentes/SubirArchivo";
import { useSesion } from "../sesion";
import { Boton, Campo, Celda, Etiqueta, Fila, Mensaje, Selector, Tabla, Tarjeta, Ubicacion, type Tono } from "../ui";
import { mensajeDe, useCarga } from "../useApi";
import type { AvanceProyecto } from "./Proyecto";
import type { ProyectoFila } from "./Proyectos";

interface Linea {
  materialId: string; materialNombre: string; color: string | null; estimado: number; optimizado: number | null; requerido: number;
  origenDato: "estimado" | "optimizado"; optimizadoDesactualizado: boolean; stock: number | null; comprometidoOtros: number; disponible: number | null; faltante: number | null;
  stockDesactualizado: boolean; aviso: "ninguno" | "por_debajo_del_minimo" | "muy_ajustado" | null;
}
interface Requerimiento { lineas: Linea[]; pedidosTerceros: { itemId: string; descripcion: string; cantidad: number }[]; sinConsumo: { itemId: string; materialNombre: string; descripcion: string }[] }
interface Resumen { materialesConFaltante: number; materialesSinDatoDeStock: number; optimizadosPorRevisar: number; whatsapp: string }
interface ListaCompras {
  comprar: { materialNombre: string; color: string | null; unidad: string; faltante: number; comprar: number }[];
  confirmarStock: { materialNombre: string; color: string | null; unidad: string; requerido: number }[];
  whatsapp: string;
}
interface MaterialDato { id: string; nombre: string; tipo: string; unidadCompra: string; imagenUrl: string | null }
interface ItemMin { id: string; descripcion: string }

const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);
const TEXTO_AVISO = {
  por_debajo_del_minimo: "Optimizado por debajo del mínimo teórico: revisa el cálculo",
  muy_ajustado: "Optimizado muy ajustado respecto al área de las piezas",
} as const;

function Indicador({ titulo, valor, tono }: { titulo: string; valor: number; tono: Tono }) {
  const barra = { ok: "border-t-emerald-600", aviso: "border-t-amber-400", error: "border-t-red-600", neutro: "border-t-gray-300", info: "border-t-blue-500" }[tono];
  return (
    <div className={`rounded-lg border border-gray-200 border-t-4 bg-white p-4 shadow-sm ${barra}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{titulo}</p>
      <p className="mt-1 text-2xl font-bold">{valor}</p>
    </div>
  );
}

export function Requerimiento() {
  const { id } = useParams();
  const { usuario } = useSesion();
  const proyecto = useCarga<ProyectoFila & { items: ItemMin[] }>(`/api/proyectos/${id}`);
  const req = useCarga<Requerimiento>(`/api/proyectos/${id}/requerimiento`);
  const resumen = useCarga<Resumen>(`/api/proyectos/${id}/resumen`);
  const avance = useCarga<AvanceProyecto>(`/api/proyectos/${id}/avance`);
  const compras = useCarga<ListaCompras>(`/api/proyectos/${id}/compras`);
  const materiales = useCarga<MaterialDato[]>("/api/materiales");
  const [formulario, setFormulario] = useState<{ materialId: string; color: string } | null>(null);
  const [archivoId, setArchivoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const puedeOptimizar = usuario ? puede(usuario.rol, "optimizado.registrar") : false;

  const mats = [...(materiales.datos ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const material = (mid: string) => mats.find((m) => m.id === mid);
  const itemDe = (iid: string) => proyecto.datos?.items.find((i) => i.id === iid)?.descripcion ?? "—";

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement | HTMLSelectElement).value.trim();
    const cantidad = Number(leer("cantidad"));
    setError(null);
    if (!Number.isFinite(cantidad) || cantidad <= 0) { setError("La cantidad optimizada debe ser mayor que 0"); return; }
    try {
      await api(`/api/proyectos/${id}/optimizado`, {
        method: "PUT",
        body: JSON.stringify({ materialId: leer("material"), color: leer("color") === "" ? null : leer("color"), cantidad, archivoId: archivoId ?? undefined }),
      });
      setFormulario(null); setArchivoId(null);
      req.recargar(); resumen.recargar(); avance.recargar(); compras.recargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  if (req.error) return <div className="flex flex-col gap-3"><Mensaje>{req.error}</Mensaje><Link className="underline" to={`/proyectos/${id}`}>← Proyecto</Link></div>;
  const lineas = req.datos?.lineas ?? [];
  const terceros = req.datos?.pedidosTerceros ?? [];
  const porMueble = (avance.datos?.items ?? []).filter((i) => i.aprobado && i.necesidades.length > 0);

  return (
    <div className="flex flex-col gap-4">
      <Ubicacion><Link to={`/proyectos/${id}`}>← {proyecto.datos?.nombre ?? "Proyecto"}</Link></Ubicacion>
      <h1 className="text-2xl font-bold">Requerimiento de materiales</h1>

      {(req.datos?.sinConsumo.length ?? 0) > 0 && (
        <Mensaje tono="aviso">
          {`Requerimiento incompleto: ${req.datos!.sinConsumo.length} pieza(s) aprobada(s) no tienen consumo cargado ni optimizado, y no se están contando: `}
          {req.datos!.sinConsumo.map((p) => `${p.descripcion} (${p.materialNombre})`).join("; ")}
        </Mensaje>
      )}

      {resumen.datos && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Indicador titulo="Materiales con faltante" valor={resumen.datos.materialesConFaltante} tono={resumen.datos.materialesConFaltante > 0 ? "error" : "ok"} />
          <Indicador titulo="Sin dato de stock" valor={resumen.datos.materialesSinDatoDeStock} tono={resumen.datos.materialesSinDatoDeStock > 0 ? "aviso" : "ok"} />
          <Indicador titulo="Optimizados por revisar" valor={resumen.datos.optimizadosPorRevisar} tono={resumen.datos.optimizadosPorRevisar > 0 ? "aviso" : "ok"} />
          <Tarjeta>
            <a className="inline-block rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800" href={resumen.datos.whatsapp} target="_blank" rel="noreferrer">Compartir por WhatsApp</a>
            <p className="mt-2 text-xs text-gray-600">Abre WhatsApp con el resumen escrito; tú eliges a quién enviarlo.</p>
          </Tarjeta>
        </div>
      )}

      {req.cargando && !req.datos && <p className="text-gray-600">Cargando…</p>}
      {req.datos && lineas.length === 0 && terceros.length === 0 && <p className="text-gray-600">Todavía no hay ítems aprobados: el requerimiento se calcula con los ítems aprobados.</p>}

      {porMueble.length > 0 && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold">Por mueble</h2>
            <p className="text-sm text-gray-600">Cuánto necesita cada ítem aprobado (estimado, antes de optimizar). La suma de todos es el total del proyecto de abajo.</p>
          </div>
          {porMueble.map((i) => (
            <Tarjeta key={i.itemId}>
              <h3 className="font-semibold text-gray-900">{i.descripcion}</h3>
              <p className="mb-2 text-sm text-gray-600">{`${i.cantidad} ${nombreDeTipo(i.tipo, i.cantidad)}`}</p>
              <ul className="flex flex-col divide-y divide-gray-100 text-sm">
                {i.necesidades.map((n) => (
                  <li key={`${n.materialId}-${n.color}`} className="flex items-center justify-between gap-3 py-1.5">
                    <span className="flex items-center gap-2">
                      {n.imagenUrl && <ImagenAmpliable src={n.imagenUrl} alt={`Imagen de ${n.materialNombre}`} className="h-8 w-8 rounded-md border border-gray-200 object-cover" />}
                      <span>{`${n.materialNombre}${n.color ? ` · ${n.color}` : ""}`}</span>
                    </span>
                    <span className="font-medium">{n.estimado === null ? "Sin estimar" : `${numero(n.estimado)} ${material(n.materialId)?.unidadCompra ?? ""}`.trim()}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          ))}
        </section>
      )}

      {lineas.length > 0 && <h2 className="text-lg font-semibold">Total del proyecto</h2>}
      {lineas.length > 0 && (
        <Tabla columnas={["Material", "Necesidad", "Origen", "Stock", "Faltante", "Avisos", ""]}>
          {lineas.map((l) => {
            const m = material(l.materialId);
            const u = m?.unidadCompra ?? "";
            return (
              <Fila key={`${l.materialId}-${l.color}`}>
                <Celda etiqueta="Material">
                  <span className="flex items-center gap-2">
                    {m?.imagenUrl && <ImagenAmpliable src={m.imagenUrl} alt={`Imagen de ${l.materialNombre}`} className="h-10 w-10 rounded-lg border border-gray-200 object-cover" />}
                    <span className="flex flex-col"><span className="font-medium">{l.materialNombre}</span>{l.color && <span className="text-gray-600">{l.color}</span>}</span>
                  </span>
                </Celda>
                <Celda etiqueta="Necesidad">{`${numero(l.requerido)} ${u}`.trim()}</Celda>
                <Celda etiqueta="Origen">
                  <span className="flex flex-wrap gap-1">
                    <Etiqueta tono={l.origenDato === "optimizado" ? "ok" : "neutro"}>{l.origenDato === "optimizado" ? "Optimizado" : "Estimado"}</Etiqueta>
                    {l.optimizadoDesactualizado && <Etiqueta tono="aviso">Optimizado desactualizado</Etiqueta>}
                  </span>
                </Celda>
                <Celda etiqueta="Stock" tono={l.stock === null ? "aviso" : undefined}>
                  {l.stock === null ? "Sin dato" : (
                    <span className="flex flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-1"><span>{`${numero(l.stock)} ${u}`.trim()}</span>{l.stockDesactualizado && <Etiqueta tono="aviso">Desactualizado</Etiqueta>}</span>
                      {l.comprometidoOtros > 0 && <span className="text-xs text-amber-800">{`${numero(l.comprometidoOtros)} ya comprometido en otros proyectos · disponible ${numero(l.disponible ?? 0)}`}</span>}
                    </span>
                  )}
                </Celda>
                <Celda etiqueta="Faltante" tono={l.faltante === null ? "aviso" : l.faltante > 0 ? "error" : "ok"}>
                  {l.faltante === null ? "Sin dato" : l.faltante > 0 ? numero(l.faltante) : "Sin faltante"}
                </Celda>
                <Celda etiqueta="Avisos">{l.aviso && l.aviso !== "ninguno" ? <span className="text-amber-800">{TEXTO_AVISO[l.aviso]}</span> : "—"}</Celda>
                <Celda etiqueta="">
                  <span className="flex flex-col items-start gap-1">
                    {puedeOptimizar && <Boton variante="suave" onClick={() => { setFormulario({ materialId: l.materialId, color: l.color ?? "" }); setError(null); }}>Registrar optimizado</Boton>}
                    {m?.tipo === "tablero" && (
                      <a className="text-sm text-blue-700 hover:underline" href={`/api/proyectos/${id}/listado-corte?materialId=${encodeURIComponent(l.materialId)}${l.color ? `&color=${encodeURIComponent(l.color)}` : ""}&formato=csv`}>Descargar listado de piezas (CSV)</a>
                    )}
                  </span>
                </Celda>
              </Fila>
            );
          })}
        </Tabla>
      )}

      {compras.datos && lineas.length > 0 && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold">Lista de compras</h2>
            <p className="text-sm text-gray-600">Lo que falta contra el stock disponible, redondeado a unidades enteras. Lo que no tiene stock al día no se manda a comprar: primero se confirma con Almacén.</p>
          </div>
          {compras.datos.comprar.length === 0
            ? <p className="text-gray-700">Nada que comprar con el stock que hay registrado.</p>
            : (
              <Tabla columnas={["Material", "Falta", "Comprar"]}>
                {compras.datos.comprar.map((l) => (
                  <Fila key={`${l.materialNombre}-${l.color}`} borde="error">
                    <Celda etiqueta="Material">{`${l.materialNombre}${l.color ? ` · ${l.color}` : ""}`}</Celda>
                    <Celda etiqueta="Falta">{`${numero(l.faltante)} ${l.unidad}`}</Celda>
                    <Celda etiqueta="Comprar"><span className="font-bold">{`${l.comprar} ${l.unidad}`}</span></Celda>
                  </Fila>
                ))}
              </Tabla>
            )}
          {compras.datos.confirmarStock.length > 0 && (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <p className="font-semibold">Confirmar el stock con Almacén antes de comprar:</p>
              <ul className="mt-1 list-disc pl-5">
                {compras.datos.confirmarStock.map((l) => <li key={`${l.materialNombre}-${l.color}`}>{`${l.materialNombre}${l.color ? ` · ${l.color}` : ""}: necesita ${numero(l.requerido)} ${l.unidad}`}</li>)}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <a className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50" href={`/api/proyectos/${id}/compras?formato=csv`}>Descargar lista de compras (CSV)</a>
            <a className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800" href={compras.datos.whatsapp} target="_blank" rel="noreferrer">Enviar lista de compras por WhatsApp</a>
          </div>
        </section>
      )}

      {puedeOptimizar && !formulario && req.datos && <div><Boton variante="suave" onClick={() => setFormulario({ materialId: mats[0]?.id ?? "", color: "" })}>Registrar optimizado de otro material</Boton></div>}
      {puedeOptimizar && formulario && (
        <Tarjeta>
          <form key={`${formulario.materialId}-${formulario.color}`} onSubmit={guardar} className="grid gap-3 sm:grid-cols-3">
            <h2 className="text-lg font-semibold sm:col-span-3">Registrar el requerimiento optimizado</h2>
            <Selector etiqueta="Material" id="material" name="material" defaultValue={formulario.materialId} opciones={mats.map((m) => ({ valor: m.id, texto: m.nombre }))} />
            <Campo etiqueta="Color" id="color" name="color" defaultValue={formulario.color} placeholder="Vacío si no aplica" />
            <Campo etiqueta="Cantidad optimizada" id="cantidad" name="cantidad" type="number" min={0} step="any" required />
            <div className="sm:col-span-3"><SubirArchivo etiqueta="Resultado de la optimización (PDF o imagen, opcional)" tipos="plano" alSubir={async (a) => { setArchivoId(a); }} /></div>
            <p className="text-xs text-gray-600 sm:col-span-3">La cantidad va en la unidad de compra (planchas, barras…). Manda sobre la estimación mientras los ítems aprobados no cambien.</p>
            {error && <div className="sm:col-span-3"><Mensaje>{error}</Mensaje></div>}
            <div className="flex gap-2 sm:col-span-3">
              <Boton type="submit">Guardar optimizado</Boton>
              <Boton type="button" variante="suave" onClick={() => { setFormulario(null); setError(null); }}>Cancelar</Boton>
            </div>
          </form>
        </Tarjeta>
      )}

      {terceros.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Pedidos a terceros</h2>
          <Tabla columnas={["Pieza", "Cantidad", "Ítem"]}>
            {terceros.map((t, i) => (
              <Fila key={`${t.itemId}-${i}`}>
                <Celda etiqueta="Pieza">{t.descripcion}</Celda>
                <Celda etiqueta="Cantidad">{numero(t.cantidad)}</Celda>
                <Celda etiqueta="Ítem">{itemDe(t.itemId)}</Celda>
              </Fila>
            ))}
          </Tabla>
        </section>
      )}
    </div>
  );
}
