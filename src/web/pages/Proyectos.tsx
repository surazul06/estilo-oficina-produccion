import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { puede } from "../../domain/permisos";
import { api } from "../api";
import { ETIQUETA_NORMA, fechaCorta } from "../formato";
import { useSesion } from "../sesion";
import { Boton, Campo, Celda, Fila, Mensaje, Selector, Tabla, Tarjeta } from "../ui";
import { mensajeDe, useCarga } from "../useApi";

export interface ProyectoFila {
  id: string; nombre: string; cliente: string; codigoOp: string | null; fechaDespacho: string | null;
  normaAplicable: "minedu_ebr" | "expediente"; estado: string;
}

export function Proyectos() {
  const { usuario } = useSesion();
  const { datos, error, cargando, recargar } = useCarga<ProyectoFila[]>("/api/proyectos");
  const [creando, setCreando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const editor = usuario ? puede(usuario.rol, "proyecto.crear") : false;

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement | HTMLSelectElement).value.trim();
    setErrorForm(null);
    try {
      await api("/api/proyectos", {
        method: "POST",
        body: JSON.stringify({
          nombre: leer("nombre"), cliente: leer("cliente"), codigoOp: leer("codigoOp") || undefined,
          normaAplicable: leer("norma"), fechaDespacho: leer("fecha") || undefined,
        }),
      });
      setCreando(false);
      recargar();
    } catch (err) {
      setErrorForm(mensajeDe(err));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Proyectos</h1>
        {editor && !creando && <Boton onClick={() => setCreando(true)}>Nuevo proyecto</Boton>}
      </div>

      {creando && (
        <Tarjeta>
          <form onSubmit={crear} className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Nombre del proyecto" id="nombre" name="nombre" required />
            <Campo etiqueta="Cliente" id="cliente" name="cliente" required />
            <Campo etiqueta="Código de OP (opcional)" id="codigoOp" name="codigoOp" placeholder="Z0100-164" />
            <Selector etiqueta="Norma aplicable" id="norma" name="norma" opciones={[{ valor: "minedu_ebr", texto: ETIQUETA_NORMA.minedu_ebr }, { valor: "expediente", texto: ETIQUETA_NORMA.expediente }]} />
            <Campo etiqueta="Fecha de entrega" id="fecha" name="fecha" type="date" />
            {errorForm && <div className="sm:col-span-2"><Mensaje>{errorForm}</Mensaje></div>}
            <div className="flex gap-2 sm:col-span-2">
              <Boton type="submit">Crear proyecto</Boton>
              <Boton type="button" variante="suave" onClick={() => { setCreando(false); setErrorForm(null); }}>Cancelar</Boton>
            </div>
          </form>
        </Tarjeta>
      )}

      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-stone-600">Cargando…</p>}
      {datos && datos.length === 0 && <p className="text-stone-600">Todavía no hay proyectos.{editor ? " Crea el primero con «Nuevo proyecto»." : ""}</p>}
      {datos && datos.length > 0 && (
        <Tabla columnas={["Proyecto", "Cliente", "OP", "Norma", "Entrega"]}>
          {datos.map((p) => (
            <Fila key={p.id}>
              <Celda etiqueta="Proyecto"><Link className="font-medium text-amber-800 underline dark:text-amber-300" to={`/proyectos/${p.id}`}>{p.nombre}</Link></Celda>
              <Celda etiqueta="Cliente">{p.cliente}</Celda>
              <Celda etiqueta="OP">{p.codigoOp ?? "—"}</Celda>
              <Celda etiqueta="Norma">{ETIQUETA_NORMA[p.normaAplicable]}</Celda>
              <Celda etiqueta="Entrega">{fechaCorta(p.fechaDespacho)}</Celda>
            </Fila>
          ))}
        </Tabla>
      )}
    </div>
  );
}
