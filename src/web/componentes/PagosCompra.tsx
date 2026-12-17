import { useState, type FormEvent } from "react";
import { api } from "../api";
import { fechaCorta } from "../formato";
import { Boton, Campo, Etiqueta, Selector, type Tono } from "../ui";
import { SubirArchivo } from "./SubirArchivo";

export interface PagoDato { id: string; monto: number; fecha: string; medio: string; nota: string | null }
export interface ComprobanteDato { id: string; tipo: "factura" | "boleta"; numero: string; monto: number; estado: "pendiente" | "controlado" | "en_revision"; archivoId: string | null }
export interface DatosPago { id: string; proveedorId: string; proveedor: string; total: number; pagado: number; estadoPago: "sin_pagar" | "parcial" | "pagado"; pagos: PagoDato[]; comprobantes: ComprobanteDato[] }

export const ETIQUETA_PAGO = { sin_pagar: "Sin pagar", parcial: "Pagado en parte", pagado: "Pagado" } as const;
export const TONO_PAGO: Record<DatosPago["estadoPago"], Tono> = { sin_pagar: "aviso", parcial: "info", pagado: "ok" };
export const ETIQUETA_COMPROBANTE = { pendiente: "Por controlar", controlado: "Controlado", en_revision: "En revisión" } as const;
export const TONO_COMPROBANTE: Record<ComprobanteDato["estado"], Tono> = { pendiente: "aviso", controlado: "ok", en_revision: "error" };
export const NOMBRE_TIPO = { factura: "Factura", boleta: "Boleta de venta" } as const;
const MEDIOS = [{ valor: "transferencia", texto: "Transferencia" }, { valor: "efectivo", texto: "Efectivo" }, { valor: "tarjeta", texto: "Tarjeta" }, { valor: "otro", texto: "Otro" }];
const soles = (n: number) => `S/ ${n.toFixed(2)}`;
const MEDIO_TEXTO = Object.fromEntries(MEDIOS.map((m) => [m.valor, m.texto]));

interface Props {
  compra: DatosPago;
  /** Otras compras vigentes de este mismo proveedor en el pedido: un comprobante puede cubrirlas también. */
  hermanas: { id: string; texto: string }[];
  puedePagar: boolean;
  puedeSubir: boolean;
  enviando: boolean;
  ejecutar: (accion: () => Promise<unknown>, alTerminar?: () => void) => Promise<void>;
  alError: (mensaje: string | null) => void;
}

/** Lo que Compras paga y los comprobantes de una compra. Solo se registra: no se emite ningún pago. */
export function PagosCompra({ compra: k, hermanas, puedePagar, puedeSubir, enviando, ejecutar, alError }: Props) {
  const [abierto, setAbierto] = useState<"pago" | "comprobante" | null>(null);
  const [archivoId, setArchivoId] = useState<string | null>(null);
  const post = (ruta: string, cuerpo: unknown) => ejecutar(() => api(ruta, { method: "POST", body: JSON.stringify(cuerpo) }), () => { setAbierto(null); setArchivoId(null); });
  const anular = (ruta: string, pregunta: string) => window.confirm(pregunta) && ejecutar(() => api(ruta, { method: "DELETE" }));
  const abrirArchivo = (id: string) => void api<{ url: string }>(`/api/archivos/${id}/url`).then((r) => window.open(r.url, "_blank", "noopener")).catch((e: unknown) => alError(e instanceof Error ? e.message : "No se pudo abrir el archivo"));

  function guardarPago(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const c = e.currentTarget.elements;
    const v = (n: string) => (c.namedItem(n) as HTMLInputElement).value.trim();
    if (v("monto") === "") { alError("Escribe el monto pagado"); return; }
    void post(`/api/compras/${k.id}/pagos`, { monto: Number(v("monto")), medio: v("medio"), ...(v("nota") ? { nota: v("nota") } : {}) });
  }

  function guardarComprobante(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const c = e.currentTarget.elements;
    const v = (n: string) => (c.namedItem(n) as HTMLInputElement).value.trim();
    if (v("monto") === "") { alError("Escribe el monto del comprobante"); return; }
    const tambien = hermanas.filter((h) => (c.namedItem(`cubre-${h.id}`) as HTMLInputElement | null)?.checked).map((h) => h.id);
    void post("/api/comprobantes", { tipo: v("tipo"), numero: v("numero"), proveedorId: k.proveedorId, monto: Number(v("monto")), compraIds: [k.id, ...tambien], ...(archivoId ? { archivoId } : {}) });
  }

  return (
    <div className="flex flex-col gap-2 border-t border-gray-200 pt-2">
      <p className="flex flex-wrap items-center gap-2">
        <span>Total {soles(k.total)} · Pagado {soles(k.pagado)}</span>
        <Etiqueta tono={TONO_PAGO[k.estadoPago]}>{ETIQUETA_PAGO[k.estadoPago]}</Etiqueta>
      </p>
      {k.pagos.map((x) => (
        <p key={x.id} className="flex flex-wrap items-center gap-2 text-gray-600">
          <span>Pago de {soles(x.monto)} · {MEDIO_TEXTO[x.medio]} · {fechaCorta(x.fecha)}{x.nota ? ` · ${x.nota}` : ""}</span>
          {puedePagar && <Boton variante="suave" disabled={enviando} aria-label={`Anular pago de ${soles(x.monto)}`} onClick={() => anular(`/api/pagos/${x.id}`, "¿Anular este pago?")}>Anular</Boton>}
        </p>
      ))}
      {k.comprobantes.length === 0 && <p><Etiqueta tono="aviso">Sin comprobante</Etiqueta></p>}
      {k.comprobantes.map((x) => (
        <p key={x.id} className="flex flex-wrap items-center gap-2 text-gray-600">
          <span>{NOMBRE_TIPO[x.tipo]} {x.numero} · {soles(x.monto)}</span>
          <Etiqueta tono={TONO_COMPROBANTE[x.estado]}>{ETIQUETA_COMPROBANTE[x.estado]}</Etiqueta>
          {x.archivoId && <Boton variante="suave" aria-label={`Ver archivo de ${x.numero}`} onClick={() => abrirArchivo(x.archivoId!)}>Ver archivo</Boton>}
          {puedeSubir && x.estado !== "controlado" && <Boton variante="suave" disabled={enviando} aria-label={`Anular comprobante ${x.numero}`} onClick={() => anular(`/api/comprobantes/${x.id}`, "¿Anular este comprobante?")}>Anular</Boton>}
        </p>
      ))}

      {abierto === "pago" && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={guardarPago}>
          <Campo etiqueta="Monto pagado (S/)" id={`pago-monto-${k.id}`} aria-label="Monto pagado (S/)" name="monto" type="number" min="0" step="any" defaultValue={Math.max(0, Math.round((k.total - k.pagado) * 100) / 100)} className="w-32" />
          <Selector etiqueta="Medio de pago" id={`pago-medio-${k.id}`} aria-label="Medio de pago" name="medio" opciones={MEDIOS} defaultValue="transferencia" />
          <Campo etiqueta="Nota" id={`pago-nota-${k.id}`} aria-label="Nota del pago" name="nota" defaultValue="" autoComplete="off" />
          <Boton type="submit" disabled={enviando}>Guardar pago</Boton>
          <Boton type="button" variante="suave" onClick={() => setAbierto(null)}>Cancelar</Boton>
        </form>
      )}
      {abierto === "comprobante" && (
        <form className="flex flex-col gap-3" onSubmit={guardarComprobante}>
          <div className="flex flex-wrap items-end gap-3">
            <Selector etiqueta="Tipo" id={`comp-tipo-${k.id}`} aria-label="Tipo de comprobante" name="tipo" opciones={[{ valor: "factura", texto: "Factura" }, { valor: "boleta", texto: "Boleta de venta" }]} defaultValue="factura" />
            <Campo etiqueta="Número" id={`comp-numero-${k.id}`} aria-label="Número del comprobante" name="numero" defaultValue="" autoComplete="off" required />
            <Campo etiqueta="Monto (S/, con IGV)" id={`comp-monto-${k.id}`} aria-label="Monto del comprobante (S/)" name="monto" type="number" min="0" step="any" defaultValue={k.total} className="w-32" />
          </div>
          {hermanas.map((h) => <label key={h.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name={`cubre-${h.id}`} />También cubre: {h.texto}</label>)}
          <SubirArchivo etiqueta="Foto o PDF del comprobante" tipos="plano" id={`comp-archivo-${k.id}`} alSubir={async (id) => { setArchivoId(id); }} />
          <div className="flex gap-2">
            <Boton type="submit" disabled={enviando}>Guardar comprobante</Boton>
            <Boton type="button" variante="suave" onClick={() => setAbierto(null)}>Cancelar</Boton>
          </div>
        </form>
      )}
      {abierto === null && (puedePagar || puedeSubir) && (
        <div className="flex flex-wrap gap-2">
          {puedePagar && k.estadoPago !== "pagado" && <Boton variante="suave" onClick={() => { alError(null); setAbierto("pago"); }}>Registrar pago</Boton>}
          {puedeSubir && <Boton variante="suave" onClick={() => { alError(null); setAbierto("comprobante"); }}>Subir comprobante</Boton>}
        </div>
      )}
    </div>
  );
}
