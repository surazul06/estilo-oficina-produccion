import { Link, useParams, useSearchParams } from "react-router-dom";
import type { Area, ClaveColor } from "../../domain/tipos";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { VisorPlano } from "../componentes/VisorPlano";
import { ETIQUETA_AREA } from "../formato";
import { Celda, Dato, Fila, Mensaje, Tabla, Ubicacion } from "../ui";
import { useCarga } from "../useApi";
import type { AvanceSinMateriales } from "./Proyecto";

interface ItemDato { id: string; proyectoId: string; descripcion: string; cantidad: number; versionModeloId: string | null; versionCongeladaId: string | null; colores: Record<string, string> }
type Canto = "delgado" | "grueso" | null;
interface PiezaDato {
  id: string; nombre: string; area: Area; materialId: string | null; cantidadPorUnidad: number; consumoPorUnidad: number | null; claveColor: ClaveColor | null;
  largoMm: number | null; anchoMm: number | null; espesorMm: number | null; respetarVeta: boolean;
  cantoL1: Canto; cantoL2: Canto; cantoA1: Canto; cantoA2: Canto; notas: string | null;
}
interface AccesorioDato { id: string; materialId: string; cantidadPorUnidad: number; area: string; claveColor: ClaveColor | null }
interface VersionDato { id: string; numero: number; piezas: PiezaDato[]; accesorios: AccesorioDato[]; planoUrl: string | null; planoTipo: string | null }
interface MaterialMin { id: string; nombre: string }

const numero = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);

/** Los cantos con tapacanto de la pieza, uno por lado; «—» si no lleva ninguno. */
function textoCantos(p: PiezaDato): string {
  const lados: [string, Canto][] = [["Largo 1", p.cantoL1], ["Largo 2", p.cantoL2], ["Ancho 1", p.cantoA1], ["Ancho 2", p.cantoA2]];
  const con = lados.filter(([, c]) => c !== null).map(([n, c]) => `${n}: ${c}`);
  return con.length > 0 ? con.join(" · ") : "—";
}

/** El despiece completo del ítem, aparte de sus datos y de la optimización: piezas por área con medidas, veta, cantos y notas. */
export function Despiece() {
  const { id, itemId } = useParams();
  // Un QR de etiqueta trae la pieza y la versión del despiece con que se imprimió.
  const [consulta] = useSearchParams();
  const piezaDeEtiqueta = consulta.get("pieza");
  const versionDeEtiqueta = consulta.get("version");
  const item = useCarga<ItemDato>(`/api/items/${itemId}`);
  const versionId = item.datos ? item.datos.versionCongeladaId ?? item.datos.versionModeloId : null;
  const version = useCarga<VersionDato>(versionId ? `/api/versiones/${versionId}` : null);
  const materiales = useCarga<MaterialMin[]>("/api/materiales?vista=breve");
  const avance = useCarga<AvanceSinMateriales>(`/api/proyectos/${id}/avance?materiales=no&item=${itemId}`);

  if (item.error) return <div className="flex flex-col gap-3"><Mensaje>{item.error}</Mensaje><Link className="underline" to={`/proyectos/${id}`}>← Proyecto</Link></div>;
  if (!item.datos) return <p className="text-gray-600">Cargando…</p>;
  const it = item.datos;
  if (it.proyectoId !== id) {
    return <div className="flex flex-col gap-3"><Mensaje>Este ítem no pertenece a este proyecto.</Mensaje><Link className="underline" to={`/proyectos/${it.proyectoId}/items/${it.id}/despiece`}>Abrir el despiece en su proyecto</Link></div>;
  }
  const d = avance.datos?.items.find((x) => x.itemId === it.id);
  const v = version.datos;
  const material = (mid: string | null) => (mid ? materiales.datos?.find((m) => m.id === mid)?.nombre ?? "—" : "—");
  const color = (clave: ClaveColor | null) => (clave ? it.colores[clave] ?? "—" : "—");
  const porArea = (area: Area) => (v?.piezas ?? []).filter((p) => p.area === area);
  const planoUrl = d?.fichaUrl ?? v?.planoUrl ?? null;
  const planoTipo = d?.fichaUrl ? "image/jpeg" : v?.planoTipo ?? null;

  return (
    <div className="flex flex-col gap-4">
      <Ubicacion><Link to={`/proyectos/${id}/items/${it.id}`}>← {it.descripcion}</Link></Ubicacion>
      <h1 className="text-2xl font-bold">{`Despiece de ${it.descripcion}`}</h1>
      {versionDeEtiqueta && it.versionCongeladaId && versionDeEtiqueta !== it.versionCongeladaId && (
        <p className="text-sm font-medium text-red-700" role="alert">⚠ Esta etiqueta es de una versión anterior del despiece: no la uses para cortar; reimprime las etiquetas.</p>
      )}

      {!versionId && <Mensaje tono="aviso">Este ítem todavía no tiene modelo enlazado: no hay despiece que mostrar.</Mensaje>}
      {versionId && version.error && <Mensaje>{version.error}</Mensaje>}

      {v && (
        <>
          <section aria-label="Datos del despiece" className="grid gap-x-8 gap-y-4 rounded-lg border border-gray-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
            <Dato etiqueta="Modelo">{`${d?.modeloNombre ?? "—"} (v${v.numero})`}</Dato>
            <Dato etiqueta="Cantidad del ítem">{it.cantidad}</Dato>
            <Dato etiqueta="Piezas distintas">{v.piezas.length}</Dato>
            <Dato etiqueta="Accesorios distintos">{v.accesorios.length}</Dato>
          </section>
          <p className="text-sm text-gray-600">{`Versión ${v.numero} de ${d?.modeloNombre ?? "este modelo"}. Las cantidades «del lote» ya multiplican por las ${it.cantidad} unidades del ítem.`}</p>

          <div className="grid gap-4 lg:grid-cols-3">
            <section aria-label="Plano del modelo" className="lg:col-span-1">
              {d?.imagenUrl && <ImagenAmpliable src={d.imagenUrl} alt={`Foto de ${d.modeloNombre ?? it.descripcion}`} className="mb-3 max-h-56 w-full rounded-md border border-gray-200 bg-white object-contain" />}
              <VisorPlano url={planoUrl} tipo={planoTipo} nombre={d?.fichaUrl ? "(ficha técnica del ítem)" : v.planoUrl ? "de la versión" : null} pagina={null} />
            </section>

            <div className="flex flex-col gap-4 lg:col-span-2">
              {(["melamina", "metal", "tercero"] as const).map((area) => {
                const piezas = porArea(area);
                if (piezas.length === 0) return null;
                return (
                  <section key={area} aria-label={ETIQUETA_AREA[area]} className="flex flex-col gap-2">
                    <h2 className="text-lg font-semibold">{ETIQUETA_AREA[area]}</h2>
                    {area === "tercero"
                      ? (
                        <Tabla columnas={["Pieza", "Por unidad", `Del lote (×${it.cantidad})`, "Notas"]}>
                          {piezas.map((p) => (
                            <Fila key={p.id}>
                              <Celda etiqueta="Pieza">{p.nombre}{piezaDeEtiqueta === p.nombre && <strong className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-xs text-amber-900">← pieza de la etiqueta</strong>}</Celda>
                              <Celda etiqueta="Por unidad">{p.cantidadPorUnidad}</Celda>
                              <Celda etiqueta="Del lote">{p.cantidadPorUnidad * it.cantidad}</Celda>
                              <Celda etiqueta="Notas">{p.notas ?? "—"}</Celda>
                            </Fila>
                          ))}
                        </Tabla>
                      )
                      : area === "metal"
                        ? (
                          <Tabla columnas={["Pieza", "Material", "Color", "Por unidad", `Del lote (×${it.cantidad})`, "Consumo por unidad", "Notas"]}>
                            {piezas.map((p) => (
                              <Fila key={p.id}>
                                <Celda etiqueta="Pieza">{p.nombre}{piezaDeEtiqueta === p.nombre && <strong className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-xs text-amber-900">← pieza de la etiqueta</strong>}</Celda>
                                <Celda etiqueta="Material">{material(p.materialId)}</Celda>
                                <Celda etiqueta="Color">{color(p.claveColor)}</Celda>
                                <Celda etiqueta="Por unidad">{p.cantidadPorUnidad}</Celda>
                                <Celda etiqueta="Del lote">{p.cantidadPorUnidad * it.cantidad}</Celda>
                                <Celda etiqueta="Consumo por unidad">{p.consumoPorUnidad === null ? "Sin cargar" : numero(p.consumoPorUnidad)}</Celda>
                                <Celda etiqueta="Notas">{p.notas ?? "—"}</Celda>
                              </Fila>
                            ))}
                          </Tabla>
                        )
                        : (
                          <Tabla columnas={["Pieza", "Material", "Color", "Por unidad", `Del lote (×${it.cantidad})`, "Medidas", "Veta", "Cantos", "Notas"]}>
                            {piezas.map((p) => (
                              <Fila key={p.id}>
                                <Celda etiqueta="Pieza">{p.nombre}{piezaDeEtiqueta === p.nombre && <strong className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-xs text-amber-900">← pieza de la etiqueta</strong>}</Celda>
                                <Celda etiqueta="Material">{material(p.materialId)}</Celda>
                                <Celda etiqueta="Color">{color(p.claveColor)}</Celda>
                                <Celda etiqueta="Por unidad">{p.cantidadPorUnidad}</Celda>
                                <Celda etiqueta="Del lote">{p.cantidadPorUnidad * it.cantidad}</Celda>
                                <Celda etiqueta="Medidas">
                                  {p.largoMm && p.anchoMm ? <span>{`${p.largoMm} × ${p.anchoMm} mm`}{p.espesorMm ? <span className="block text-xs text-gray-600">{`${p.espesorMm} mm de espesor`}</span> : null}</span> : "—"}
                                </Celda>
                                <Celda etiqueta="Veta">{p.respetarVeta ? "Sí" : "No"}</Celda>
                                <Celda etiqueta="Cantos">{textoCantos(p)}</Celda>
                                <Celda etiqueta="Notas">{p.notas ?? "—"}</Celda>
                              </Fila>
                            ))}
                          </Tabla>
                        )}
                  </section>
                );
              })}

              {v.accesorios.length > 0 && (
                <section aria-label="Accesorios" className="flex flex-col gap-2">
                  <h2 className="text-lg font-semibold">Accesorios</h2>
                  <ul className="flex flex-col gap-1 text-sm">
                    {v.accesorios.map((a) => (
                      <li key={a.id}>{`${material(a.materialId)}${color(a.claveColor) !== "—" ? ` · ${color(a.claveColor)}` : ""} · ${numero(a.cantidadPorUnidad)} por unidad · ${numero(a.cantidadPorUnidad * it.cantidad)} del lote (${a.area})`}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
