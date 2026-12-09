import { useState, type ChangeEvent } from "react";
import { asignarFichas } from "../../domain/fichas-op";
import { leerOrdenDePedido } from "../../domain/op-parser";
import { normalizarTexto } from "../../domain/texto";
import { api, ErrorApi } from "../api";
import { abrirFichasDe } from "../fichas-pdf";
import { leerPdf } from "../leer-pdf";
import { enLotes } from "../lotes";
import { subirArchivo } from "../subida";
import { Mensaje, Tarjeta } from "../ui";
import { mensajeDe } from "../useApi";

const clave = (descripcion: string) => normalizarTexto(descripcion).replace(/\s+/g, " ");

/** Para un proyecto ya importado: vuelve a leer su OP y le asigna a cada ítem la ficha de su página (los que ya la tienen no se tocan). */
export function CargarFichas({ items, alTerminar }: { items: { id: string; descripcion: string; fichaArchivoId: string | null }[]; alTerminar: () => void }) {
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ texto: string; error: boolean } | null>(null);

  async function elegido(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setResultado(null);
    setTrabajando("Leyendo el PDF…");
    try {
      const op = leerOrdenDePedido(await leerPdf(archivo));
      if (op.items.length === 0) { setResultado({ texto: op.avisos[0] ?? "No encontré la tabla de ítems en ese PDF.", error: true }); return; }
      const abiertas = await abrirFichasDe(archivo);
      const asignacion = asignarFichas(op.items, abiertas.paginas, Math.max(...op.items.map((i) => i.pagina)));
      if (asignacion.porItem.size === 0) { setResultado({ texto: asignacion.aviso ?? "Ese PDF no trae fichas técnicas después de la tabla.", error: true }); return; }

      // Cada ítem del proyecto se busca en la OP por su descripción. Una descripción repetida (en la OP o en el proyecto) no identifica
      // un ítem: esos no se asignan, porque podrían quedar con la ficha de otro. Los que ya tienen ficha se dejan como están.
      const contar = (descripciones: string[]) => descripciones.reduce((m, d) => m.set(clave(d), (m.get(clave(d)) ?? 0) + 1), new Map<string, number>());
      const enOp = contar(op.items.map((i) => i.descripcion)), enProyecto = contar(items.map((i) => i.descripcion));
      const numeroPorDescripcion = new Map(op.items.map((i) => [clave(i.descripcion), i.numero]));
      const sinFicha = items.filter((i) => i.fichaArchivoId === null);
      const repetida = (d: string) => (enOp.get(clave(d)) ?? 0) > 1 || (enProyecto.get(clave(d)) ?? 0) > 1;
      const repetidas = sinFicha.filter((i) => numeroPorDescripcion.has(clave(i.descripcion)) && repetida(i.descripcion)).length;
      const pendientes = sinFicha.filter((i) => !repetida(i.descripcion)).flatMap((i) => {
        const numero = numeroPorDescripcion.get(clave(i.descripcion));
        const pagina = numero === undefined ? undefined : asignacion.porItem.get(numero);
        return numero !== undefined && pagina !== undefined ? [{ id: i.id, numero, pagina }] : [];
      });
      const sinOp = sinFicha.filter((i) => !numeroPorDescripcion.has(clave(i.descripcion))).length;

      let hechas = 0;
      let fallidas = 0;
      let yaTenian = 0;
      setTrabajando(`Preparando las fichas: 0 de ${pendientes.length}…`);
      await enLotes(pendientes, async ({ id, numero, pagina }) => {
        try {
          const blob = await abiertas.generar(pagina);
          const archivoId = await subirArchivo(new File([blob], `ficha-item-${numero}.jpg`, { type: "image/jpeg" }));
          // El servidor la escribe solo si el ítem sigue sin ficha: si otra persona la cargó mientras tanto, no se pisa.
          await api(`/api/items/${id}/ficha`, { method: "PUT", body: JSON.stringify({ archivoId, soloSiVacia: true }) });
          hechas++;
        } catch (e) { if (e instanceof ErrorApi && e.status === 409) yaTenian++; else fallidas++; }
        setTrabajando(`Preparando las fichas: ${hechas + fallidas + yaTenian} de ${pendientes.length}…`);
      });
      const partes = [`Listo: ${hechas} ${hechas === 1 ? "ficha asignada" : "fichas asignadas"}.`];
      if (sinOp > 0) partes.push(`${sinOp} ${sinOp === 1 ? "ítem no figura" : "ítems no figuran"} en esa OP.`);
      if (repetidas > 0) partes.push(`${repetidas} ${repetidas === 1 ? "ítem con descripción repetida: asígnale" : "ítems con descripción repetida: asígnales"} su ficha a mano.`);
      if (yaTenian > 0) partes.push(`${yaTenian} ${yaTenian === 1 ? "ya tenía" : "ya tenían"} ficha y no se tocó.`);
      if (fallidas > 0) partes.push(`${fallidas} no se pudo${fallidas === 1 ? "" : "ieron"} preparar: inténtalo de nuevo.`);
      setResultado({ texto: partes.join(" "), error: fallidas > 0 });
      alTerminar();
    } catch (err) {
      setResultado({ texto: mensajeDe(err), error: true });
    } finally {
      setTrabajando(null);
    }
  }

  // Se ofrece mientras falten fichas, y se queda mostrando el resultado aunque ya no falte ninguna.
  if (!items.some((i) => i.fichaArchivoId === null) && !resultado && !trabajando) return null;
  return (
    <Tarjeta><div className="flex flex-col gap-1">
      <label htmlFor="cargar-fichas" className="text-xs font-medium text-gray-500">Cargar fichas desde la OP (PDF)</label>
      <input id="cargar-fichas" type="file" accept="application/pdf,.pdf" onChange={(e) => void elegido(e)} disabled={trabajando !== null} className="text-sm" />
      {trabajando && <p role="status" className="text-sm text-gray-600">{trabajando}</p>}
      {resultado && (resultado.error ? <Mensaje>{resultado.texto}</Mensaje> : <p role="status" className="text-sm font-medium text-emerald-800">{resultado.texto}</p>)}
      <p className="text-xs text-gray-500">Elige la misma OP con la que se creó el proyecto: cada ítem recibe la hoja de su mueble. Se lee en tu computadora.</p>
    </div></Tarjeta>
  );
}
