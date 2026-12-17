import { useState, type ChangeEvent, type FormEvent } from "react";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { CargaExcelAlmacen } from "../componentes/CargaExcelAlmacen";
import { CargaStock } from "../componentes/CargaStock";
import { NuevoMaterial } from "../componentes/NuevoMaterial";
import { ImagenAmpliable } from "../componentes/ImagenAmpliable";
import { useSesion } from "../sesion";
import { esUnidadEntera } from "../../domain/unidades";
import { SubirArchivo } from "../componentes/SubirArchivo";
import { Boton, Campo, Celda, Etiqueta, Fila, Mensaje, Tabla, Tarjeta } from "../ui";
import { leerTexto, mensajeDe, useCarga } from "../useApi";

/** Mismo plazo que usa el cálculo del requerimiento: un stock de más de 30 días ya no es confiable. */
const DIAS_VIGENTE = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

interface StockFila { color: string | null; cantidad: number; actualizadoEn: string }
interface MaterialLista {
  id: string; nombre: string; tipo: string; espesorMm: number | null; unidadCompra: string; unidadConsumo: string;
  factorConversion: number; merma: number; stock: StockFila[]; imagenUrl: string | null; ubicacion: string | null;
}
interface ResultadoImportacion { importados: number; errores: { fila: number; mensaje: string }[] }

const vencido = (s: StockFila) => Date.now() - new Date(s.actualizadoEn).getTime() > DIAS_VIGENTE * DIA_MS;
const formato = (n: number) => new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 }).format(n);

export function Materiales() {
  const { usuario } = useSesion();
  const { datos, error, cargando, recargar } = useCarga<MaterialLista[]>("/api/materiales");
  const [registrando, setRegistrando] = useState<string | null>(null);
  const [ubicando, setUbicando] = useState<string | null>(null);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [importacion, setImportacion] = useState<ResultadoImportacion | null>(null);
  const [errorImport, setErrorImport] = useState<string | null>(null);
  const editor = usuario ? puede(usuario.rol, "stock.editar") : false;
  const materiales = [...(datos ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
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

  async function importar(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setErrorImport(null); setImportacion(null);
    try {
      const texto = await leerTexto(archivo);
      setImportacion(await api<ResultadoImportacion>("/api/materiales/importar", { method: "POST", headers: { "content-type": "text/csv" }, body: texto }));
      recargar();
    } catch (err) {
      setErrorImport(mensajeDe(err));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">Almacén</h1>
        <p className="text-sm text-gray-600">Materiales, ubicación y stock por color.</p>
      </div>

      {editor && <CargaExcelAlmacen alAplicar={recargar} />}

      {editor && <NuevoMaterial alCrear={recargar} />}

      {editor && <CargaStock alAplicar={recargar} />}

      {editor && (
        <Tarjeta>
          <div className="flex flex-col gap-1">
            <label htmlFor="csv" className="text-sm font-medium text-gray-700">Importar materiales nuevos (archivo CSV)</label>
            <input id="csv" type="file" accept=".csv,text/csv" onChange={(e) => void importar(e)} className="text-sm" />
            <p className="text-xs text-gray-600">Columnas obligatorias: nombre, tipo, unidadCompra, unidadConsumo, factorConversion. Las filas válidas se importan; las demás se listan abajo para corregirlas.</p>
          </div>
          {errorImport && <div className="mt-3"><Mensaje>{errorImport}</Mensaje></div>}
          {importacion && (
            <div className="mt-3 flex flex-col gap-2">
              <Mensaje tono="aviso">{`Importados: ${importacion.importados}`}</Mensaje>
              {importacion.errores.length > 0 && (
                <ul className="flex flex-col gap-1 text-sm text-red-800">
                  {importacion.errores.map((er) => <li key={er.fila}>{`Fila ${er.fila}: ${er.mensaje}`}</li>)}
                </ul>
              )}
            </div>
          )}
        </Tarjeta>
      )}

      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && materiales.length === 0 && <p className="text-gray-600">Todavía no hay materiales.{editor ? " Importa un CSV para empezar." : ""}</p>}
      {materiales.length > 0 && (
        <Tabla columnas={["Foto", "Material", "Se compra en", "Ubicación", "Stock por color", ""]}>
          {materiales.map((m) => (
            <Fila key={m.id}>
              <Celda etiqueta="Foto">
                <span className="flex flex-col gap-1">
                  {m.imagenUrl
                    ? <ImagenAmpliable src={m.imagenUrl} alt={`Imagen de ${m.nombre}`} className="h-14 w-14 rounded-lg border border-gray-200 object-cover" />
                    : <span className="grid h-14 w-14 place-items-center rounded-lg border border-dashed border-gray-300 text-[10px] text-gray-500">Sin foto</span>}
                  {editor && (
                    <SubirArchivo etiqueta={`Foto de ${m.nombre}`} tipos="imagen" id={`foto-${m.id}`}
                      alSubir={async (archivoId) => { await api(`/api/materiales/${m.id}/imagen`, { method: "PUT", body: JSON.stringify({ archivoId }) }); recargar(); }} />
                  )}
                </span>
              </Celda>
              <Celda etiqueta="Material">{m.nombre}</Celda>
              <Celda etiqueta="Se compra en">{m.unidadCompra}</Celda>
              <Celda etiqueta="Ubicación">
                <span className="flex flex-col gap-1">
                  <span>{m.ubicacion ?? "—"}</span>
                  {editor && <Boton variante="suave" onClick={() => { setUbicando(m.id); setRegistrando(null); setErrorForm(null); }}>Editar ubicación</Boton>}
                </span>
              </Celda>
              <Celda etiqueta="Stock por color">
                {m.stock.length === 0
                  ? <Etiqueta>Sin dato</Etiqueta>
                  : (
                    <span className="flex flex-col gap-1">
                      {m.stock.map((s) => (
                        <span key={s.color ?? "_"} className="flex flex-wrap items-center gap-2">
                          <span>{`${s.color ?? "Sin color"}: ${formato(s.cantidad)} ${m.unidadCompra}`}</span>
                          {vencido(s) && <Etiqueta tono="aviso">Desactualizado</Etiqueta>}
                        </span>
                      ))}
                    </span>
                  )}
              </Celda>
              <Celda etiqueta="">{editor && <Boton variante="suave" onClick={() => { setRegistrando(m.id); setUbicando(null); setErrorForm(null); }}>Registrar stock</Boton>}</Celda>
            </Fila>
          ))}
        </Tabla>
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
