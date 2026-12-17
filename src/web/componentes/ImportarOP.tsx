import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { emparejarModelo, type ModeloBiblioteca } from "../../domain/emparejar-modelo";
import { asignarFichas } from "../../domain/fichas-op";
import { leerOrdenDePedido, type ResultadoOP } from "../../domain/op-parser";
import { api } from "../api";
import { abrirFichasDe, type FichasAbiertas } from "../fichas-pdf";
import { ETIQUETA_NORMA } from "../formato";
import { leerPdf } from "../leer-pdf";
import { enLotes } from "../lotes";
import { especificacionDeDescripcion } from "../../domain/especificacion";
import { subirArchivo } from "../subida";
import { Boton, Campo, Celda, Etiqueta, Fila, Mensaje, Selector, Tabla, Tarjeta } from "../ui";
import { mensajeDe, useCarga } from "../useApi";

interface ModeloLista { id: string; codigo: string; nombre: string; categoria: string; versiones: { id: string; numero: number; estado: string }[] }
const ETIQUETA_COLOR: Record<string, string> = { melamina: "Melamina", canto: "Canto", metal: "Metal", regaton: "Regatón", asiento: "Asiento", respaldo: "Respaldo" };

interface Lectura {
  archivo: File; op: ResultadoOP;
  /** Fichas técnicas del PDF y a qué ítem corresponde cada una (vacío si no hay o no cuadran). */
  fichas: { abiertas: FichasAbiertas | null; porItem: Map<number, number>; aviso: string | null };
}
/** Sube una Orden de Pedido en PDF: se lee en el navegador, se muestra lo leído y un clic crea el proyecto completo. */
export function ImportarOP({ alCrear }: { alCrear: (proyectoId: string) => void }) {
  const modelos = useCarga<ModeloLista[]>("/api/modelos");
  const [lectura, setLectura] = useState<Lectura | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [creando, setCreando] = useState(false);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const biblioteca = useMemo<ModeloBiblioteca[]>(() => (modelos.datos ?? []).map((m) => ({
    modeloId: m.id, codigo: m.codigo, nombre: m.nombre, categoria: m.categoria,
    versionId: [...m.versiones].filter((v) => v.estado === "validada").sort((a, b) => b.numero - a.numero)[0]?.id ?? null,
  })), [modelos.datos]);
  const opcionesModelo = biblioteca.filter((m) => m.versionId).map((m) => ({ valor: m.versionId!, texto: `${m.codigo} · ${m.nombre}` }));

  // Las sugerencias se calculan al mostrar (no al elegir el PDF): así no dependen de si la biblioteca ya terminó de cargar.
  const sugerido = useMemo(() => new Map((lectura?.op.items ?? []).map((i) => {
    const r = emparejarModelo(i.descripcion, biblioteca);
    const codigo = r ? biblioteca.find((m) => m.modeloId === r.modeloId)!.codigo : null;
    // Si el modelo existe pero su versión aún no está validada, no se enlaza: se avisa cuál hay que validar.
    return [i.numero, r ? { versionId: r.versionId, texto: codigo!, confianza: r.confianza } : null] as const;
  })), [lectura, biblioteca]);

  async function elegido(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setError(null); setLectura(null);
    if (archivo.type !== "application/pdf" && !archivo.name.toLowerCase().endsWith(".pdf")) { setError("Elige un archivo PDF"); return; }
    setLeyendo(true);
    try {
      const op = leerOrdenDePedido(await leerPdf(archivo));
      if (op.items.length === 0) { setError(op.avisos[0] ?? "No encontré la tabla de ítems."); return; }
      // Las fichas técnicas (una página por ítem) son opcionales: si no se pueden leer, el proyecto se crea igual.
      let fichas: Lectura["fichas"] = { abiertas: null, porItem: new Map(), aviso: null };
      try {
        const abiertas = await abrirFichasDe(archivo);
        const ultimaTabla = Math.max(...op.items.map((i) => i.pagina));
        fichas = { abiertas, ...asignarFichas(op.items, abiertas.paginas, ultimaTabla) };
      } catch { /* sin fichas */ }
      setLectura({ archivo, op, fichas });
    } catch {
      setError("No pude leer ese PDF. Si es una foto o un escaneo sin texto, no se puede leer automáticamente: cárgalo ítem por ítem.");
    } finally {
      setLeyendo(false);
      e.target.value = "";
    }
  }

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!lectura) return;
    const campos = e.currentTarget.elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement | HTMLSelectElement).value.trim();
    setError(null); setCreando(true);
    try {
      const archivoFuenteId = await subirArchivo(lectura.archivo);
      // Imagen de la ficha de cada ítem: se prepara en el navegador y se sube. Si una falla, ese ítem queda sin imagen.
      const imagenes = new Map<number, string>();
      const { abiertas, porItem } = lectura.fichas;
      if (abiertas && porItem.size > 0) {
        let hechas = 0;
        setProgreso(`Preparando las fichas: 0 de ${porItem.size}…`);
        await enLotes([...porItem.entries()], async ([numero, pagina]) => {
          try {
            const blob = await abiertas.generar(pagina);
            imagenes.set(numero, await subirArchivo(new File([blob], `ficha-item-${numero}.jpg`, { type: "image/jpeg" })));
          } catch { /* ese ítem queda sin imagen */ }
          setProgreso(`Preparando las fichas: ${++hechas} de ${porItem.size}…`);
        });
      }
      setProgreso(null);
      const r = await api<{ proyectoId: string }>("/api/proyectos/importar", {
        method: "POST",
        body: JSON.stringify({
          proyecto: { nombre: leer("nombre"), cliente: leer("cliente"), codigoOp: leer("codigoOp") || undefined, fechaDespacho: leer("fecha") || undefined, normaAplicable: leer("norma") },
          archivoFuenteId,
          items: lectura.op.items.map((i) => ({
            descripcion: i.descripcion, cantidad: i.cantidad ?? 0, colores: i.colores, codigo: i.codigo ?? undefined,
            material: especificacionDeDescripcion(i.descripcion).material ?? undefined, medida: especificacionDeDescripcion(i.descripcion).medida ?? undefined, versionModeloId: leer(`modelo-${i.numero}`) || undefined,
            imagenArchivoId: imagenes.get(i.numero), fichaArchivoId: imagenes.get(i.numero),
          })),
        }),
      });
      setLectura(null);
      alCrear(r.proyectoId);
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setCreando(false); setProgreso(null);
    }
  }

  if (!lectura) {
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor="importar-op" className="text-xs font-medium text-gray-500">Importar Orden de Pedido (PDF)</label>
        <input id="importar-op" type="file" accept="application/pdf,.pdf" onChange={(e) => void elegido(e)} disabled={leyendo} className="text-sm" />
        {leyendo && <p role="status" className="text-sm text-gray-600">Leyendo el PDF…</p>}
        {error && <Mensaje>{error}</Mensaje>}
        <p className="text-xs text-gray-500">Se lee en tu computadora, sin costo. Crea el proyecto y todos sus ítems; tú solo confirmas.</p>
      </div>
    );
  }

  const { op } = lectura;
  const sinCantidad = op.items.filter((i) => i.cantidad === null).length;
  return (
    <Tarjeta>
      <form onSubmit={crear} className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Revisa lo que leí</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Campo etiqueta="Nombre del proyecto" id="op-nombre" name="nombre" defaultValue={op.proyecto ?? ""} required />
          <Campo etiqueta="Cliente" id="op-cliente" name="cliente" defaultValue={op.cliente ?? ""} required />
          <Campo etiqueta="Código de OP" id="op-codigo" name="codigoOp" defaultValue={op.codigoOp ?? ""} />
          <Campo etiqueta="Fecha de entrega" id="op-fecha" name="fecha" type="date" defaultValue={op.fechaDespacho ?? ""} />
          <Selector etiqueta="Norma aplicable" id="op-norma" name="norma" defaultValue="minedu_ebr"
            opciones={[{ valor: "minedu_ebr", texto: ETIQUETA_NORMA.minedu_ebr }, { valor: "expediente", texto: ETIQUETA_NORMA.expediente }]} />
        </div>

        {(op.avisos.length > 0 || lectura.fichas.aviso) && (
          <ul className="flex flex-col gap-1 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            {[...op.avisos, ...(lectura.fichas.aviso ? [lectura.fichas.aviso] : [])].map((a) => <li key={a}>{a}</li>)}
          </ul>
        )}

        <Tabla columnas={["N.º", "Descripción", "Cantidad", "Modelo de la biblioteca", "Colores"]}>
          {op.items.map((i) => {
            const s = sugerido.get(i.numero);
            return (
              <Fila key={i.numero} borde={i.cantidad === null ? "error" : s ? "ok" : "aviso"}>
                <Celda etiqueta="N.º">{i.numero}</Celda>
                <Celda etiqueta="Descripción">
                  <span className="flex flex-col gap-1">
                    <span>{i.descripcion}</span>
                    {lectura.fichas.porItem.has(i.numero) && <Etiqueta tono="info">{`Ficha: pág. ${lectura.fichas.porItem.get(i.numero)}`}</Etiqueta>}
                  </span>
                </Celda>
                <Celda etiqueta="Cantidad">{i.cantidad ?? "—"}</Celda>
                <Celda etiqueta="Modelo de la biblioteca">
                  <span className="flex flex-col gap-1">
                    {!s ? <Etiqueta tono="aviso">Sin modelo: requerirá despiece</Etiqueta>
                      : !s.versionId ? <Etiqueta tono="aviso">{`${s.texto} existe, pero su versión no está validada`}</Etiqueta>
                      : <Etiqueta tono={s.confianza === "alta" ? "ok" : "aviso"}>{`${s.texto} · ${s.confianza === "alta" ? "coincide" : "confírmalo"}`}</Etiqueta>}
                    <select key={s?.versionId ?? "ninguno"} aria-label={`Modelo del ítem ${i.numero}`} name={`modelo-${i.numero}`} defaultValue={s?.versionId ?? ""}
                      className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm">
                      <option value="">Sin modelo</option>
                      {opcionesModelo.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                    </select>
                  </span>
                </Celda>
                <Celda etiqueta="Colores">
                  {Object.keys(i.colores).length === 0 ? "—" : Object.entries(i.colores).map(([k, v]) => `${ETIQUETA_COLOR[k] ?? k}: ${v}`).join(" · ")}
                </Celda>
              </Fila>
            );
          })}
        </Tabla>

        {error && <Mensaje>{error}</Mensaje>}
        <div className="flex flex-wrap gap-2">
          <Boton type="submit" disabled={creando || sinCantidad > 0 || op.filasSinLeer > 0}>{creando ? (progreso ?? "Creando…") : `Crear proyecto con ${op.items.length} ítems`}</Boton>
          <Boton type="button" variante="suave" onClick={() => { setLectura(null); setError(null); }}>Cancelar</Boton>
        </div>
        {op.filasSinLeer > 0 && <p className="text-sm text-red-700">{`Hay ${op.filasSinLeer} fila(s) cuyo número de ítem no se leyó: crear el proyecto así dejaría la OP incompleta. Corrige el PDF o cárgalos a mano.`}</p>}
        {sinCantidad > 0 && <p className="text-sm text-red-700">{`Hay ${sinCantidad} ítem(s) sin cantidad legible: corrige el PDF o cárgalos a mano.`}</p>}
        <p className="text-xs text-gray-500">Los ítems se crean «por revisar»: Diseño los aprueba como siempre. Nada se aprueba solo.</p>
      </form>
    </Tarjeta>
  );
}
