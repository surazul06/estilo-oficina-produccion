import { test, expect } from "bun:test";
import { cleanup as cleanupAntes, fireEvent, waitFor, within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { opDePrueba } from "../../domain/op-fixtura";
import { archivo, itemProyecto, modelo, proyecto, versionModelo } from "../../db/schema";
import type { PaginaOP } from "../../domain/fichas-op";
import { usarAbridorDeFichas } from "../fichas-pdf";
import { usarLectorDePdf } from "../leer-pdf";
import { entornoWeb, montar, screen, usarDom } from "../prueba";
import type { Rol } from "../../domain/tipos";

usarDom();

const pdf = () => new File([new Uint8Array([37, 80, 68, 70, 45])], "OP_164.pdf", { type: "application/pdf" });

async function pantalla(rol: Rol | null = "ventas", config = {}) {
  const { deps } = await entornoWeb(rol, config);
  const [m] = await deps.db.insert(modelo).values({ codigo: "ESC-DOC", nombre: "Escritorio para docente de melamina 120×60×80 con 2 cajones", categoria: "escritorio" }).returning();
  const [v] = await deps.db.insert(versionModelo).values({ modeloId: m!.id, numero: 1, estado: "validada" }).returning();
  usarLectorDePdf(async () => opDePrueba());
  usarAbridorDeFichas(async () => ({ paginas: [], generar: async () => new Blob() })); // por defecto, una OP sin fichas
  montar("/proyectos");
  return { deps, versionId: v!.id };
}
const elegir = async () => fireEvent.change(await screen.findByLabelText("Importar Orden de Pedido (PDF)"), { target: { files: [pdf()] } });

test("al elegir el PDF muestra lo que leyó para revisar antes de crear", async () => {
  await pantalla();
  await elegir();
  await screen.findByRole("heading", { name: "Revisa lo que leí" });
  expect((screen.getByLabelText("Nombre del proyecto") as HTMLInputElement).value).toBe("CETPRO GUADALUPE");
  expect((screen.getByLabelText("Cliente") as HTMLInputElement).value).toBe("CONSORCIO EJECUTOR A8");
  expect((screen.getByLabelText("Código de OP") as HTMLInputElement).value).toBe("Z0100-164");
  expect((screen.getByLabelText("Fecha de entrega") as HTMLInputElement).value).toBe("2026-12-02");
});

test("lista cada ítem con su cantidad y colores", async () => {
  await pantalla();
  await elegir();
  const tabla = within(await screen.findByRole("table"));
  expect(tabla.getByText(/ESCRITORIO PARA DOCENTES/)).toBeTruthy();
  expect(tabla.getByText("11")).toBeTruthy();
  expect(tabla.getAllByText(/RAL negro texturado/).length).toBeGreaterThan(0);
});

test("empareja el ítem con el modelo de la biblioteca y lo deja preseleccionado", async () => {
  const { versionId } = await pantalla();
  await elegir();
  const selector = (await screen.findByLabelText("Modelo del ítem 2")) as HTMLSelectElement;
  expect(selector.value).toBe(versionId);
  expect((screen.getByLabelText("Modelo del ítem 1") as HTMLSelectElement).value).toBe(""); // sin modelo parecido
  expect(screen.getAllByText("Sin modelo: requerirá despiece").length).toBe(2); // los ítems 1 y 3 no tienen modelo parecido
});

test("la sugerencia usa la categoría real del modelo: un modelo de categoría «silla» no se sugiere para un escritorio aunque su nombre lo diga", async () => {
  const { deps } = await pantalla();
  await deps.db.update(modelo).set({ categoria: "silla" });
  cleanupAntes();
  usarLectorDePdf(async () => opDePrueba());
  montar("/proyectos");
  await elegir();
  expect(((await screen.findByLabelText("Modelo del ítem 2")) as HTMLSelectElement).value).toBe("");
});

test("muestra los avisos de la lectura, como la suma que no coincide con el total del documento", async () => {
  await pantalla();
  await elegir();
  await screen.findByText(/La suma de las cantidades \(41\) no coincide con el total del documento \(217\)/);
});

test("al confirmar crea el proyecto con todos sus ítems, enlaza el modelo y abre el proyecto", async () => {
  const { deps, versionId } = await pantalla();
  await elegir();
  fireEvent.click(await screen.findByRole("button", { name: "Crear proyecto con 3 ítems" }));
  await screen.findByRole("heading", { name: "CETPRO GUADALUPE" });
  const [p] = await deps.db.select().from(proyecto);
  expect(p).toMatchObject({ codigoOp: "Z0100-164", normaAplicable: "minedu_ebr" });
  const items = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.proyectoId, p!.id));
  expect(items.map((i) => i.cantidad).sort((a, b) => a - b)).toEqual([10, 11, 20]);
  expect(items.find((i) => i.cantidad === 11)).toMatchObject({ versionModeloId: versionId, estado: "por_revisar" });
  expect(items.find((i) => i.cantidad === 20)!.colores).toMatchObject({ melamina: "Haya" });
  expect(items.every((i) => i.archivoFuenteId !== null)).toBe(true); // el PDF queda como fuente
});

test("se puede corregir un dato antes de crear (por ejemplo el nombre del proyecto y la norma)", async () => {
  const { deps } = await pantalla();
  await elegir();
  fireEvent.change(await screen.findByLabelText("Nombre del proyecto"), { target: { value: "Aulas de innovación" } });
  fireEvent.change(screen.getByLabelText("Norma aplicable"), { target: { value: "expediente" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear proyecto con 3 ítems" }));
  await screen.findByRole("heading", { name: "Aulas de innovación" });
  expect((await deps.db.select().from(proyecto))[0]!.normaAplicable).toBe("expediente");
});

test("se puede quitar el modelo sugerido de un ítem antes de crear", async () => {
  const { deps } = await pantalla();
  await elegir();
  fireEvent.change(await screen.findByLabelText("Modelo del ítem 2"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Crear proyecto con 3 ítems" }));
  await screen.findByRole("heading", { name: "CETPRO GUADALUPE" });
  expect((await deps.db.select().from(itemProyecto)).every((i) => i.versionModeloId === null)).toBe(true);
});

test("cancelar descarta la lectura y no crea nada", async () => {
  const { deps } = await pantalla();
  await elegir();
  fireEvent.click(await screen.findByRole("button", { name: "Cancelar" }));
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Revisa lo que leí" })).toBeNull());
  expect((await deps.db.select().from(proyecto)).length).toBe(0);
});

test("importar dos veces la misma OP muestra el aviso y no duplica", async () => {
  const { deps } = await pantalla();
  await deps.db.insert(proyecto).values({ nombre: "Ya cargado", cliente: "X", codigoOp: "Z0100-164", normaAplicable: "expediente" });
  await elegir();
  fireEvent.click(await screen.findByRole("button", { name: "Crear proyecto con 3 ítems" }));
  await screen.findByText(/Ya existe un proyecto con la OP Z0100-164/);
  expect((await deps.db.select().from(proyecto)).length).toBe(1);
});

test("un PDF que no es una Orden de Pedido explica el problema en vez de quedar en blanco", async () => {
  await pantalla();
  usarLectorDePdf(async () => [{ texto: "Hola", x: 10, y: 10, ancho: 20, pagina: 1 }]);
  await elegir();
  await screen.findByText(/No encontré la tabla de ítems/);
  expect(screen.queryByRole("heading", { name: "Revisa lo que leí" })).toBeNull();
});

test("un PDF dañado muestra un error claro", async () => {
  await pantalla();
  usarLectorDePdf(async () => { throw new Error("Invalid PDF structure"); });
  await elegir();
  await screen.findByText(/No pude leer ese PDF/);
});

test("un archivo que no es PDF se rechaza sin intentar leerlo", async () => {
  await pantalla();
  fireEvent.change(await screen.findByLabelText("Importar Orden de Pedido (PDF)"), { target: { files: [new File(["x"], "foto.png", { type: "image/png" })] } });
  await screen.findByText("Elige un archivo PDF");
});

test("Planta no ve la opción de importar", async () => {
  await pantalla("planta");
  await screen.findByRole("heading", { name: "Proyectos" });
  expect(screen.queryByLabelText("Importar Orden de Pedido (PDF)")).toBeNull();
});

test("quien abrió el enlace sin entrar (solo lectura) no ve la opción de importar", async () => {
  await pantalla(null, { accesoAbierto: true });
  await screen.findByText("Solo lectura");
  expect(screen.queryByLabelText("Importar Orden de Pedido (PDF)")).toBeNull();
});

test("si el modelo parecido existe pero su versión no está validada, lo dice y no lo enlaza", async () => {
  const { deps } = await pantalla();
  await deps.db.insert(modelo).values({ codigo: "SIL-DOC-PRISMA", nombre: "Silla para docente, modelo Prisma (asiento 50 cm)", categoria: "silla" }); // sin versión validada
  cleanupAntes();
  usarLectorDePdf(async () => opDePrueba());
  montar("/proyectos");
  await elegir();
  await screen.findByText("SIL-DOC-PRISMA existe, pero su versión no está validada");
  expect((screen.getByLabelText("Modelo del ítem 3") as HTMLSelectElement).value).toBe("");
});

// La OP de prueba tiene 3 ítems: tabla en la pág. 1, ficha de colores en la 2 y una ficha por ítem desde la 3.
const PAGINAS: PaginaOP[] = [
  { pagina: 1, fragmentos: 90, encabezado: "Orden de Pedido" }, { pagina: 2, fragmentos: 150, encabezado: "FICHA DE COLORES Z0100-164" },
  { pagina: 3, fragmentos: 99, encabezado: "Vista" }, { pagina: 4, fragmentos: 120, encabezado: "Vista" }, { pagina: 5, fragmentos: 150, encabezado: "Vista" },
];
const conFichas = (paginas: PaginaOP[], generadas: number[] = []) =>
  usarAbridorDeFichas(async () => ({ paginas, generar: async (n) => { generadas.push(n); return new Blob([`ficha ${n}`], { type: "image/jpeg" }); } }));

test("muestra de qué página sale la ficha de cada ítem y, al crear, sube esas imágenes y las deja en cada ítem", async () => {
  const { deps } = await pantalla();
  const generadas: number[] = [];
  conFichas(PAGINAS, generadas);
  await elegir();
  const tabla = within(await screen.findByRole("table"));
  await waitFor(() => expect(tabla.getByText("Ficha: pág. 3")).toBeTruthy());
  expect(tabla.getByText("Ficha: pág. 4")).toBeTruthy();
  expect(tabla.getByText("Ficha: pág. 5")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Crear proyecto con 3 ítems/ }));
  await screen.findByRole("heading", { name: "CETPRO GUADALUPE" });
  expect(generadas.sort()).toEqual([3, 4, 5]);
  const items = await deps.db.select().from(itemProyecto);
  expect(items.length).toBe(3);
  for (const i of items) {
    expect(i.fichaArchivoId).toBeTruthy();
    expect(i.imagenArchivoId).toBe(i.fichaArchivoId);
  }
  const subidos = await deps.db.select().from(archivo);
  expect(subidos.filter((a) => a.tipo === "image/jpeg").length).toBe(3);
});

test("si las fichas no cuadran con los ítems, avisa y crea el proyecto igual, sin imágenes", async () => {
  const { deps } = await pantalla();
  conFichas(PAGINAS.slice(0, 4)); // 2 fichas para 3 ítems
  await elegir();
  await screen.findByText(/La OP trae 2 fichas y 3 ítems/);
  fireEvent.click(screen.getByRole("button", { name: /Crear proyecto con 3 ítems/ }));
  await screen.findByRole("heading", { name: "CETPRO GUADALUPE" });
  expect((await deps.db.select().from(itemProyecto)).every((i) => i.fichaArchivoId === null)).toBe(true);
});

test("si no se pueden preparar las fichas, el proyecto se crea igual", async () => {
  const { deps } = await pantalla();
  usarAbridorDeFichas(async () => ({ paginas: PAGINAS, generar: async () => { throw new Error("sin lienzo"); } }));
  await elegir();
  await screen.findByRole("heading", { name: "Revisa lo que leí" });
  fireEvent.click(screen.getByRole("button", { name: /Crear proyecto con 3 ítems/ }));
  await screen.findByRole("heading", { name: "CETPRO GUADALUPE" });
  expect((await deps.db.select().from(itemProyecto)).length).toBe(3);
});

test("si una fila de la tabla no se pudo leer, no se deja crear el proyecto incompleto", async () => {
  await pantalla();
  usarLectorDePdf(async () => opDePrueba().map((x) => (x.texto === "2" && x.pagina === 1 ? { ...x, texto: "?" } : x)));
  await elegir();
  await screen.findByRole("heading", { name: "Revisa lo que leí" });
  expect((screen.getByRole("button", { name: /Crear proyecto/ }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getAllByText(/número de ítem que no pude leer/).length).toBeGreaterThan(0);
});
