import { useState, type FormEvent } from "react";
import { api } from "../api";
import { Boton, Campo, Mensaje, Selector, Tarjeta } from "../ui";
import { mensajeDe } from "../useApi";

const TIPOS = [
  { valor: "accesorio", texto: "Accesorio" }, { valor: "insumo", texto: "Insumo" }, { valor: "pintura", texto: "Pintura" },
  { valor: "tubo", texto: "Tubo / perfil" }, { valor: "tablero", texto: "Tablero" }, { valor: "electrico", texto: "Eléctrico" },
  { valor: "embalaje", texto: "Embalaje" }, { valor: "otro", texto: "Otro (vidrio, acrílico…)" },
];

/** Alta de un material o ítem que no viene en el Excel: nombre, tipo, unidad y, si se quiere, su stock inicial. */
export function NuevoMaterial({ alCrear }: { alCrear: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [creado, setCreado] = useState<string | null>(null);

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const campos = form.elements;
    const valor = (n: string) => (campos.namedItem(n) as HTMLInputElement).value.trim();
    const nombre = valor("nuevo-nombre"), unidad = valor("nuevo-unidad"), color = valor("nuevo-color"), cantidad = valor("nuevo-cantidad");
    setError(null); setCreado(null);
    if (cantidad !== "" && !(Number(cantidad) >= 0)) { setError("La cantidad debe ser un número, 0 o mayor"); return; }
    try {
      const m = await api<{ id: string }>("/api/materiales", { method: "POST", body: JSON.stringify({ nombre, tipo: valor("nuevo-tipo"), unidadCompra: unidad, unidadConsumo: unidad, factorConversion: 1 }) });
      if (cantidad !== "") await api(`/api/materiales/${m.id}/stock`, { method: "PUT", body: JSON.stringify({ color: color === "" ? null : color, cantidad: Number(cantidad) }) });
      setCreado(nombre);
      form.reset();
      alCrear();
    } catch (err) { setError(mensajeDe(err)); }
  }

  return (
    <Tarjeta>
      <details>
        <summary className="cursor-pointer text-lg font-semibold">Agregar un material nuevo</summary>
        <form onSubmit={(e) => void crear(e)} className="mt-3 flex flex-col gap-3">
          <p className="text-sm text-gray-600">Para un ítem o línea que no está en el Excel. Si luego aparece en el Excel con el mismo nombre, se actualiza su stock sin duplicarlo.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Nombre" id="nuevo-nombre" name="nuevo-nombre" required maxLength={120} />
            <Selector etiqueta="Tipo" id="nuevo-tipo" name="nuevo-tipo" opciones={TIPOS} defaultValue="accesorio" />
            <Campo etiqueta="Unidad (unidad, caja, m, galón…)" id="nuevo-unidad" name="nuevo-unidad" required maxLength={30} defaultValue="unidad" />
            <Campo etiqueta="Cantidad inicial (opcional)" id="nuevo-cantidad" name="nuevo-cantidad" type="number" min={0} step="any" />
            <Campo etiqueta="Color (opcional)" id="nuevo-color" name="nuevo-color" maxLength={60} />
          </div>
          {error && <Mensaje>{error}</Mensaje>}
          {creado && <Mensaje tono="aviso">{`Se agregó «${creado}».`}</Mensaje>}
          <div><Boton type="submit">Agregar material</Boton></div>
        </form>
      </details>
    </Tarjeta>
  );
}
