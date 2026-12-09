import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { opDePrueba } from "../../domain/op-fixtura";
import { leerOrdenDePedido } from "../../domain/op-parser";
import type { PaginaOP } from "../../domain/fichas-op";
import { archivo, itemProyecto, proyecto } from "../../db/schema";
import { usarAbridorDeFichas } from "../fichas-pdf";
import { usarLectorDePdf } from "../leer-pdf";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

const PAGINAS: PaginaOP[] = [
  { pagina: 1, fragmentos: 90, encabezado: "Orden de Pedido" }, { pagina: 2, fragmentos: 150, encabezado: "FICHA DE COLORES Z0100-164" },
  { pagina: 3, fragmentos: 99, encabezado: "Vista" }, { pagina: 4, fragmentos: 120, encabezado: "Vista" }, { pagina: 5, fragmentos: 150, encabezado: "Vista" },
];
const pdf = () => new File([new Uint8Array([37, 80, 68, 70, 45])], "OP_164.pdf", { type: "application/pdf" });

/** Un proyecto ya importado antes de que existieran las fichas: sus ítems tienen la descripción de la OP y nada más. */
async function pantalla(paginas: PaginaOP[] = PAGINAS, generadas: number[] = []) {
  const { deps } = await entornoWeb("diseno");
  const op = leerOrdenDePedido(opDePrueba());
  const [p] = await deps.db.insert(proyecto).values({ nombre: "CETPRO", cliente: "A8", codigoOp: "Z0100-164", normaAplicable: "minedu_ebr" }).returning();
  const items = await deps.db.insert(itemProyecto).values(op.items.map((i) => ({ proyectoId: p!.id, descripcion: i.descripcion, cantidad: i.cantidad ?? 1 }))).returning();
  usarLectorDePdf(async () => opDePrueba());
  usarAbridorDeFichas(async () => ({ paginas, generar: async (n) => { generadas.push(n); return new Blob([`ficha ${n}`], { type: "image/jpeg" }); } }));
  montar(`/proyectos/${p!.id}`);
  return { deps, items, op };
}
const elegir = async () => fireEvent.change(await screen.findByLabelText("Cargar fichas desde la OP (PDF)"), { target: { files: [pdf()] } });

test("asigna a cada ítem la ficha de su página, buscándolo por la descripción de la OP", async () => {
  const generadas: number[] = [];
  const { deps, items, op } = await pantalla(PAGINAS, generadas);
  await elegir();
  await screen.findByText(/Listo: 3 fichas asignadas/);
  expect(generadas.sort()).toEqual([3, 4, 5]);
  const filas = await deps.db.select().from(itemProyecto);
  for (const it of items) {
    const numero = op.items.find((i) => i.descripcion === it.descripcion)!.numero; // ítem 1 → pág. 3, 2 → 4, 3 → 5
    const fila = filas.find((f) => f.id === it.id)!;
    expect(fila.fichaArchivoId).toBeTruthy();
    expect(fila.imagenArchivoId).toBe(fila.fichaArchivoId);
    const [a] = await deps.db.select().from(archivo).where(eq(archivo.id, fila.fichaArchivoId!));
    expect(a!.nombreOriginal).toBe(`ficha-item-${numero}.jpg`);
  }
});

test("no pisa la ficha de un ítem que ya la tiene", async () => {
  const generadas: number[] = [];
  const { deps, items } = await pantalla(PAGINAS, generadas);
  const [previa] = await deps.db.insert(archivo).values({ tipo: "image/jpeg", clave: "previa.jpg", nombreOriginal: "previa.jpg", tamanoBytes: 5 }).returning();
  await deps.db.update(itemProyecto).set({ fichaArchivoId: previa!.id, imagenArchivoId: previa!.id }).where(eq(itemProyecto.id, items[0]!.id));
  await elegir();
  await screen.findByText(/Listo: 2 fichas asignadas/);
  expect((await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, items[0]!.id)))[0]!.fichaArchivoId).toBe(previa!.id);
});

test("dos ítems con la misma descripción no reciben la misma ficha: se dejan sin asignar y se avisa", async () => {
  const generadas: number[] = [];
  const { deps, items } = await pantalla(PAGINAS, generadas);
  const [p] = await deps.db.select().from(proyecto);
  // Un cuarto ítem con la descripción del primero (la OP trae uno solo): no hay forma de saber cuál es cuál.
  await deps.db.insert(itemProyecto).values({ proyectoId: p!.id, descripcion: items[0]!.descripcion, cantidad: 1 });
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  montar(`/proyectos/${p!.id}`);
  await elegir();
  await screen.findByText(/Listo: 2 fichas asignadas/);
  expect(screen.getByText(/2 ítems con descripción repetida: asígnales su ficha a mano/)).toBeTruthy();
  const filas = await deps.db.select().from(itemProyecto);
  expect(filas.filter((f) => f.descripcion === items[0]!.descripcion).map((f) => f.fichaArchivoId)).toEqual([null, null]);
  expect(generadas.sort()).toEqual([4, 5]);
});

test("si otra persona cargó la ficha de un ítem mientras tanto, no se pisa y se cuenta aparte", async () => {
  const { deps, items } = await pantalla();
  const [previa] = await deps.db.insert(archivo).values({ tipo: "image/jpeg", clave: "previa.jpg", nombreOriginal: "previa.jpg", tamanoBytes: 5 }).returning();
  // La pantalla ya cargó los ítems sin ficha; aquí alguien más le pone la ficha al primero antes de que termine la carga.
  usarAbridorDeFichas(async () => ({ paginas: PAGINAS, generar: async (n) => {
    await deps.db.update(itemProyecto).set({ fichaArchivoId: previa!.id, imagenArchivoId: previa!.id }).where(eq(itemProyecto.id, items[0]!.id));
    return new Blob([`ficha ${n}`], { type: "image/jpeg" });
  } }));
  await elegir();
  await screen.findByText(/Listo: 2 fichas asignadas/);
  expect(screen.getByText(/1 ya tenía ficha y no se tocó/)).toBeTruthy();
  expect((await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, items[0]!.id)))[0]!.fichaArchivoId).toBe(previa!.id);
});

test("si las fichas no cuadran con los ítems de la OP, avisa y no asigna nada", async () => {
  const generadas: number[] = [];
  await pantalla(PAGINAS.slice(0, 4), generadas); // 2 fichas para 3 ítems
  await elegir();
  await screen.findByText(/La OP trae 2 fichas y 3 ítems/);
  expect(generadas).toEqual([]);
});

test("los ítems del proyecto que no están en esa OP se dejan como estaban y se cuentan", async () => {
  const { deps } = await pantalla();
  const [p] = await deps.db.select().from(proyecto);
  await deps.db.insert(itemProyecto).values({ proyectoId: p!.id, descripcion: "Pizarra acrílica agregada a mano", cantidad: 2 });
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  montar(`/proyectos/${p!.id}`);
  await elegir();
  await screen.findByText(/Listo: 3 fichas asignadas/);
  expect(screen.getByText(/1 ítem no figura en esa OP/)).toBeTruthy();
});

test("quien no puede cargar ítems no ve el cargador de fichas", async () => {
  const { deps } = await entornoWeb("planta");
  const [p] = await deps.db.insert(proyecto).values({ nombre: "CETPRO", cliente: "A8", normaAplicable: "minedu_ebr" }).returning();
  await deps.db.insert(itemProyecto).values({ proyectoId: p!.id, descripcion: "Mesa", cantidad: 1 });
  montar(`/proyectos/${p!.id}`);
  await screen.findByRole("heading", { name: "CETPRO" });
  expect(screen.queryByLabelText("Cargar fichas desde la OP (PDF)")).toBeNull();
});

test("si todos los ítems ya tienen su ficha no se ofrece cargarlas", async () => {
  const { deps } = await entornoWeb("diseno");
  const [p] = await deps.db.insert(proyecto).values({ nombre: "CETPRO", cliente: "A8", normaAplicable: "minedu_ebr" }).returning();
  const [f] = await deps.db.insert(archivo).values({ tipo: "image/jpeg", clave: "f.jpg", nombreOriginal: "f.jpg", tamanoBytes: 5 }).returning();
  await deps.db.insert(itemProyecto).values({ proyectoId: p!.id, descripcion: "Mesa", cantidad: 1, fichaArchivoId: f!.id });
  montar(`/proyectos/${p!.id}`);
  await waitFor(() => expect(screen.getByRole("heading", { name: "CETPRO" })).toBeTruthy());
  expect(screen.queryByLabelText("Cargar fichas desde la OP (PDF)")).toBeNull();
});

test("al terminar el mensaje «Listo» sigue visible aunque ya no falte ninguna ficha", async () => {
  await pantalla();
  await elegir();
  await screen.findByText(/Listo: 3 fichas asignadas/);
  await new Promise((r) => setTimeout(r, 300)); // da tiempo a que el proyecto se recargue y ya no falte ninguna ficha
  expect(screen.getByText(/Listo: 3 fichas asignadas/)).toBeTruthy();
});
