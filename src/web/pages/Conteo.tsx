import { useState } from "react";
import { Link } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { normalizarTexto } from "../../domain/texto";
import { esUnidadEntera } from "../../domain/unidades";
import { api } from "../api";
import { useSesion } from "../sesion";
import { Boton, Campo, Mensaje, Selector, Tarjeta } from "../ui";
import { mensajeDe, useCarga } from "../useApi";

interface MaterialContable {
  id: string; nombre: string; unidadCompra: string; ubicacion: string | null;
  stock: { color: string | null; cantidad: number; revision: number }[];
}
/** Una línea a contar: un material y color, con el saldo que había cuando se escribió la cantidad. */
interface Fila {
  clave: string; materialId: string; nombre: string; unidad: string; ubicacion: string;
  color: string | null; saldo: number | null; revision: number | null;
}

const SIN_UBICACION = "-";
const formato = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);
const nombreDe = (f: Fila) => (f.color ? `${f.nombre} (${f.color})` : f.nombre);

function filasDe(materiales: MaterialContable[]): Fila[] {
  return [...materiales].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).flatMap((m) =>
    (m.stock.length ? m.stock : [null]).map((s) => ({
      clave: JSON.stringify([m.id, s?.color ?? ""]), materialId: m.id, nombre: m.nombre, unidad: m.unidadCompra,
      ubicacion: m.ubicacion ?? "", color: s?.color ?? null, saldo: s?.cantidad ?? null, revision: s?.revision ?? null,
    })));
}

function errorDeCantidad(f: Fila, texto: string): string | null {
  const n = Number(texto);
  if (!Number.isFinite(n) || n < 0) return `${nombreDe(f)}: la cantidad debe ser 0 o mayor`;
  if (esUnidadEntera(f.unidad) && !Number.isInteger(n)) return `${nombreDe(f)}: se cuenta en ${f.unidad}s completas`;
  return null;
}

/** Conteo físico: se escribe lo contado, se revisan las diferencias y se registra todo junto en el historial. */
export function Conteo() {
  const { usuario } = useSesion();
  const { datos, error, cargando, recargar } = useCarga<MaterialContable[]>("/api/materiales");
  /** Lo escrito, junto a la fila tal como se veía al escribirlo: así un cambio posterior del saldo se detecta. */
  const [contado, setContado] = useState<Record<string, { fila: Fila; texto: string }>>({});
  const [ubicacion, setUbicacion] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [revisando, setRevisando] = useState(false);
  const [aviso, setAviso] = useState<{ tono: "error" | "ok"; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  /** Sube al registrar, para que los casilleros vuelvan a quedar en blanco. */
  const [ronda, setRonda] = useState(0);

  if (usuario && !puede(usuario.rol, "stock.editar")) return <p className="text-gray-700">El conteo lo registran Almacén y Compras.</p>;

  const filas = filasDe(datos ?? []);
  const ubicaciones = [...new Set(filas.map((f) => f.ubicacion).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  const visibles = filas.filter((f) =>
    (ubicacion === "" || ubicacion === (f.ubicacion || SIN_UBICACION)) && normalizarTexto(`${f.nombre} ${f.color ?? ""}`).includes(normalizarTexto(busqueda)));
  // Si el saldo de una fila cambió desde que se escribió su cantidad, esa cantidad ya no vale: hay que volver a contarla.
  const actuales = new Map(filas.map((f) => [f.clave, f.revision]));
  const anotadas = Object.values(contado).filter((a) => actuales.has(a.fila.clave) && actuales.get(a.fila.clave) === a.fila.revision);
  const diferencias = anotadas.filter((a) => a.fila.saldo !== Number(a.texto)).length;

  function anotar(fila: Fila, texto: string) {
    setAviso(null);
    setContado((antes) => {
      const despues = { ...antes };
      if (texto === "") delete despues[fila.clave];
      else despues[fila.clave] = { fila: antes[fila.clave]?.fila.revision === fila.revision ? antes[fila.clave]!.fila : fila, texto };
      return despues;
    });
  }

  function revisar() {
    const malo = anotadas.map((a) => errorDeCantidad(a.fila, a.texto)).find(Boolean);
    if (malo) { setAviso({ tono: "error", texto: malo }); return; }
    setAviso(null);
    setRevisando(true);
  }

  async function registrar() {
    setGuardando(true);
    setAviso(null);
    try {
      const r = await api<{ registradas: number; omitidas: number }>("/api/stock/conteo", {
        method: "POST",
        body: JSON.stringify({ filas: anotadas.map((a) => ({ materialId: a.fila.materialId, color: a.fila.color, cantidad: Number(a.texto), revision: a.fila.revision })) }),
      });
      setContado({});
      setRonda((n) => n + 1);
      setRevisando(false);
      setAviso(r.omitidas > 0
        ? { tono: "error", texto: `Se registraron ${r.registradas} filas. ${r.omitidas} cambiaron en ese momento y no se guardaron: vuelve a contarlas.` }
        : { tono: "ok", texto: `Conteo registrado: ${r.registradas} filas. Cada cambio quedó en el historial del material.` });
    } catch (err) {
      // El saldo cambió o falló el envío: se vuelve a la lista con lo escrito, ya con los saldos actuales.
      setAviso({ tono: "error", texto: mensajeDe(err) });
      setRevisando(false);
    } finally {
      recargar();
      setGuardando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link to="/almacen" className="text-sm text-blue-700 hover:underline">← Almacén</Link>
        <h1 className="text-2xl font-bold">{revisando ? "Revisar diferencias" : "Conteo físico"}</h1>
        <p className="text-sm text-gray-600">Escribe lo que contaste. Deja en blanco lo que no contaste.</p>
      </div>
      {aviso && (aviso.tono === "error" ? <Mensaje>{aviso.texto}</Mensaje> : <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{aviso.texto}</p>)}
      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-sm text-gray-600">Cargando materiales…</p>}

      {revisando ? (
        <Tarjeta className="flex flex-col gap-3">
          <p className="font-medium">{`${diferencias} diferencias en ${anotadas.length} filas contadas`}</p>
          <ul className="flex flex-col divide-y divide-gray-100">
            {anotadas.map(({ fila, texto }) => (
              <li key={fila.clave} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span className="font-medium">{nombreDe(fila)}</span>
                <span>{fila.saldo === null
                  ? `Primer registro: ${formato(Number(texto))} ${fila.unidad}`
                  : `${formato(fila.saldo)} → ${formato(Number(texto))} ${fila.unidad}${fila.saldo === Number(texto) ? " (coincide)" : ""}`}</span>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Boton type="button" disabled={guardando} onClick={registrar}>{guardando ? "Registrando…" : "Registrar conteo"}</Boton>
            <Boton type="button" variante="suave" disabled={guardando} onClick={() => setRevisando(false)}>Corregir</Boton>
          </div>
        </Tarjeta>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Selector etiqueta="Ubicación" id="ubicacion" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)}
              opciones={[{ valor: "", texto: "Todas" }, { valor: SIN_UBICACION, texto: "Sin ubicación" }, ...ubicaciones.map((u) => ({ valor: u, texto: u }))]} />
            <Campo etiqueta="Buscar material o color" id="buscar" type="search" defaultValue={busqueda} onInput={(e) => setBusqueda(e.currentTarget.value)} />
          </div>
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gray-50 py-2">
            <span className="text-sm text-gray-600">{`${anotadas.length} contadas · ${visibles.length} a la vista`}</span>
            <Boton type="button" disabled={anotadas.length === 0} onClick={revisar}>Revisar diferencias</Boton>
          </div>
          <ul className="flex flex-col gap-2">
            {visibles.map((f) => (
              <li key={`${f.clave}:${f.revision}:${ronda}`} className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2">
                <label htmlFor={f.clave} className="min-w-0">
                  <span className="block font-medium">{nombreDe(f)}</span>
                  <span className="block text-xs text-gray-500">{`${f.ubicacion || "Sin ubicación"} · ${f.unidad}`}</span>
                </label>
                <input id={f.clave} type="number" min={0} step={esUnidadEntera(f.unidad) ? 1 : "any"} inputMode={esUnidadEntera(f.unidad) ? "numeric" : "decimal"} placeholder="—"
                  defaultValue={contado[f.clave]?.fila.revision === f.revision ? contado[f.clave]!.texto : ""} onInput={(e) => anotar(f, e.currentTarget.value)}
                  className="w-24 rounded-md border border-gray-300 px-3 py-2 text-right text-base" />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
