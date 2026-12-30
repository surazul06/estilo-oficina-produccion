import { useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { puede } from "../../domain/permisos";
import { normalizarTexto } from "../../domain/texto";
import { api } from "../api";
import { useSesion } from "../sesion";
import { Boton, Campo, Celda, Etiqueta, Fila, Mensaje, Selector, Tabla, Tarjeta } from "../ui";
import { mensajeDe, useCarga } from "../useApi";

export interface VersionResumen { id: string; numero: number; estado: "borrador" | "validada" | "obsoleta" }
interface ModeloLista { id: string; codigo: string; nombre: string; nivel: string | null; categoria: string; versiones: VersionResumen[] }

export const ETIQUETA_VERSION = { borrador: "Borrador", validada: "Validada", obsoleta: "Obsoleta" } as const;
const NIVELES = [{ valor: "", texto: "Todos" }, { valor: "inicial", texto: "Inicial" }, { valor: "primaria", texto: "Primaria" }, { valor: "secundaria", texto: "Secundaria" }];
const textoNivel = (n: string | null) => NIVELES.find((x) => x.valor === n)?.texto ?? "—";

export function Modelos() {
  const { usuario } = useSesion();
  const { datos, error, cargando, recargar } = useCarga<ModeloLista[]>("/api/modelos");
  const [nivel, setNivel] = useState("");
  const [categoria, setCategoria] = useState("");
  const [texto, setTexto] = useState("");
  // Desde la ficha de un ítem sin despiece se llega con el código y el nombre ya puestos.
  const [params] = useSearchParams();
  const codigoSugerido = params.get("codigo") ?? "";
  const [creando, setCreando] = useState(codigoSugerido !== "");
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const editor = usuario ? puede(usuario.rol, "biblioteca.editar") : false;

  const categorias = useMemo(() => [...new Set((datos ?? []).map((m) => m.categoria))].sort(), [datos]);
  const visibles = useMemo(() => {
    const buscado = normalizarTexto(texto);
    return (datos ?? []).filter((m) =>
      (!nivel || m.nivel === nivel) && (!categoria || m.categoria === categoria)
      && (!buscado || normalizarTexto(`${m.nombre} ${m.codigo}`).includes(buscado)));
  }, [datos, nivel, categoria, texto]);

  function buscar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTexto(((e.currentTarget.elements.namedItem("q") as HTMLInputElement | null)?.value ?? "").trim());
  }

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const leer = (n: string) => (campos.namedItem(n) as HTMLInputElement | HTMLSelectElement | null)?.value.trim() ?? "";
    setErrorForm(null);
    try {
      await api("/api/modelos", { method: "POST", body: JSON.stringify({ codigo: leer("codigo"), nombre: leer("nombre"), nivel: leer("nivel") || undefined, categoria: leer("categoria") }) });
      setCreando(false);
      recargar();
    } catch (err) {
      setErrorForm(mensajeDe(err));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Modelos</h1>
        {editor && !creando && <Boton onClick={() => setCreando(true)}>Nuevo modelo</Boton>}
      </div>

      {creando && (
        <Tarjeta>
          <form onSubmit={crear} className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Código" id="codigo" name="codigo" required defaultValue={codigoSugerido} />
            <Campo etiqueta="Nombre" id="nombre" name="nombre" required defaultValue={params.get("nombre") ?? ""} />
            <Selector etiqueta="Nivel del modelo" id="nivel-nuevo" name="nivel" opciones={[{ valor: "", texto: "Sin nivel" }, ...NIVELES.slice(1)]} />
            <Campo etiqueta="Categoría" id="categoria" name="categoria" required placeholder="mesa, silla, escritorio…" />
            {errorForm && <div className="sm:col-span-2"><Mensaje>{errorForm}</Mensaje></div>}
            <div className="flex gap-2 sm:col-span-2">
              <Boton type="submit">Crear modelo</Boton>
              <Boton type="button" variante="suave" onClick={() => { setCreando(false); setErrorForm(null); }}>Cancelar</Boton>
            </div>
          </form>
        </Tarjeta>
      )}

      <Tarjeta>
        <div className="flex flex-wrap items-end gap-3">
          <GlassTabs aria-label="Nivel" value={nivel} onValueChange={setNivel} options={NIVELES.map((n) => ({ value: n.valor, label: n.texto }))} />
          <Selector etiqueta="Filtrar categoría" id="f-categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} opciones={[{ valor: "", texto: "Todas" }, ...categorias.map((c) => ({ valor: c, texto: c }))]} />
          <form onSubmit={buscar} className="flex items-end gap-2">
            <Campo etiqueta="Buscar" id="q" name="q" type="search" placeholder="Nombre o código" />
            <Boton type="submit" variante="suave">Buscar</Boton>
          </form>
        </div>
      </Tarjeta>

      {error && <Mensaje>{error}</Mensaje>}
      {cargando && !datos && <p className="text-gray-600">Cargando…</p>}
      {datos && (visibles.length === 0
        ? <p className="text-gray-600">No hay modelos con esos filtros.</p>
        : (
          <Tabla columnas={["Código", "Nombre", "Nivel", "Categoría", "Versiones"]}>
            {visibles.map((m) => (
              <Fila key={m.id}>
                <Celda etiqueta="Código">{m.codigo}</Celda>
                <Celda etiqueta="Nombre"><Link className="font-medium text-blue-700 hover:underline" to={`/modelos/${m.id}`}>{m.nombre}</Link></Celda>
                <Celda etiqueta="Nivel">{textoNivel(m.nivel)}</Celda>
                <Celda etiqueta="Categoría">{m.categoria}</Celda>
                <Celda etiqueta="Versiones">
                  {m.versiones.length === 0 ? "Sin versiones" : [...m.versiones].sort((a, b) => a.numero - b.numero).map((v) => (
                    <span key={v.id} className="mr-2 inline-block"><Etiqueta tono={v.estado === "validada" ? "ok" : v.estado === "obsoleta" ? "error" : "neutro"}>{`v${v.numero} · ${ETIQUETA_VERSION[v.estado]}`}</Etiqueta></span>
                  ))}
                </Celda>
              </Fila>
            ))}
          </Tabla>
        ))}
    </div>
  );
}
