import { test, expect } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { material, movimientoStock, stock } from "../../db/schema";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

/** Abre el menú «⋯» de la primera tarjeta y elige una acción. */
function desdeMenu(accion: "Editar ubicación" | "Foto", indice = 0) {
  fireEvent.click(screen.getAllByRole("button", { name: /^Más acciones de / })[indice]!);
  fireEvent.click(screen.getByRole("menuitem", { name: accion }));
}

/** El botón de una acción en la tarjeta o fila de un material (la lista va ordenada por urgencia, no por nombre). */
function botonDe(nombre: string, boton: string) {
  const contenedor = screen.getAllByText(nombre)[0]!.closest("li, tr") as HTMLElement;
  return within(contenedor).getByRole("button", { name: boton });
}

const DIA = 24 * 60 * 60 * 1000;
async function conMateriales(rol: "almacen" | "planta" = "almacen") {
  const { deps } = await entornoWeb(rol);
  const [mel] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const [tubo] = await deps.db.insert(material).values({ nombre: "Tubo 2x2", tipo: "tubo", unidadCompra: "barra", unidadConsumo: "m", factorConversion: 6 }).returning();
  return { deps, mel: mel!.id, tubo: tubo!.id };
}

test("el stock se muestra por material y color", async () => {
  const { deps, mel } = await conMateriales();
  await deps.db.insert(stock).values([
    { materialId: mel, color: "Negro", cantidad: 5, actualizadoEn: new Date() },
    { materialId: mel, color: "Griss", cantidad: 10, actualizadoEn: new Date() },
    { materialId: mel, color: "Rovere", cantidad: 3, actualizadoEn: new Date() },
  ]);
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  expect(screen.getByText(/Negro/)).toBeTruthy();
  expect(screen.getByText(/Griss/)).toBeTruthy();
  expect(screen.getByText(/Rovere/)).toBeTruthy();
});

test("stock de hace más de 30 días muestra 'Desactualizado'", async () => {
  const { deps, mel } = await conMateriales();
  await deps.db.insert(stock).values({ materialId: mel, color: "Negro", cantidad: 5, actualizadoEn: new Date(Date.now() - 45 * DIA) });
  montar("/materiales");
  await screen.findByText("Desactualizado");
});

test("stock reciente no muestra 'Desactualizado'", async () => {
  const { deps, mel } = await conMateriales();
  await deps.db.insert(stock).values({ materialId: mel, color: "Negro", cantidad: 5, actualizadoEn: new Date() });
  montar("/materiales");
  await screen.findByText(/Negro/);
  expect(screen.queryByText("Desactualizado")).toBeNull();
});

test("un material sin registro de stock muestra 'Sin dato', no 0", async () => {
  await conMateriales();
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  expect(screen.getAllByText("Sin dato").length).toBe(2);
});

test("almacén registra stock y queda guardado con la cantidad", async () => {
  const { mel } = await conMateriales("almacen");
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  fireEvent.click(screen.getAllByRole("button", { name: "Registrar stock" })[0]!);
  fireEvent.change(screen.getByLabelText("Color"), { target: { value: "Negro" } });
  fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar stock" }));
  await screen.findByText(/Negro/);
  const lista = (await (await fetch("/api/materiales")).json()) as { id: string; stock: { color: string; cantidad: number }[] }[];
  expect(lista.find((m) => m.id === mel)!.stock).toMatchObject([{ color: "Negro", cantidad: 5 }]);
});

test("planta ve el stock pero no puede registrarlo ni cargar el Excel", async () => {
  await conMateriales("planta");
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  expect(screen.queryByRole("button", { name: "Registrar stock" })).toBeNull();
  expect(screen.queryByLabelText("Archivo Excel (.xlsx)")).toBeNull();
});

test("Almacén sube la foto de un accesorio y se ve en la tabla", async () => {
  await conMateriales("almacen");
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  const foto = new File([new Uint8Array([255, 216, 255])], "melamina.jpg", { type: "image/jpeg" });
  desdeMenu("Foto");
  fireEvent.change(screen.getByLabelText("Foto de Melamina 18 mm"), { target: { files: [foto] } });
  const img = await screen.findByAltText("Imagen de Melamina 18 mm");
  expect((img as HTMLImageElement).src).toContain("https://almacen.falso/");
});

test("Almacén busca foto en internet, elige una opción y queda guardada", async () => {
  await conMateriales("almacen");
  const base = globalThis.fetch;
  const llamadas: string[] = [];
  globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = String(entrada);
    if (/\/api\/materiales\/[^/]+\/fotos/.test(url)) return Response.json({ consulta: "x", opciones: [{ url: "https://api.openverse.org/v1/images/1/thumb/", titulo: "Plancha de melamina", fuente: "flickr" }] });
    if (/\/foto-web$/.test(url)) { llamadas.push(String(init?.body)); return Response.json({ id: "x", imagenArchivoId: "y" }); }
    return base(entrada, init);
  }) as typeof fetch;
  montar("/almacen");
  await screen.findByText("Melamina 18 mm");
  desdeMenu("Foto");
  fireEvent.click(screen.getByRole("button", { name: "Buscar foto" }));
  fireEvent.click(await screen.findByRole("button", { name: "Usar esta foto: Plancha de melamina" }));
  await waitFor(() => expect(llamadas).toEqual([JSON.stringify({ url: "https://api.openverse.org/v1/images/1/thumb/" })]));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Buscar foto" })).toBeNull());
});

test("el formulario de stock se abre dentro de la fila y solo hay uno abierto a la vez", async () => {
  await conMateriales("almacen");
  montar("/almacen");
  await screen.findByText("Melamina 18 mm");
  const [primero, segundo] = screen.getAllByRole("button", { name: "Registrar stock" });
  fireEvent.click(primero!);
  const fila = primero!.closest("li")!;
  expect(fila.querySelector("form")).not.toBeNull();
  fireEvent.click(segundo!);
  await waitFor(() => expect(fila.querySelector("form")).toBeNull());
  expect(segundo!.closest("li")!.querySelector("form")).not.toBeNull();
  expect(document.querySelectorAll("li form").length).toBe(1);
});

test("Planta no puede subir fotos", async () => {
  await conMateriales("planta");
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  expect(screen.queryByLabelText("Foto de Melamina 18 mm")).toBeNull();
});

test("la lista se agrupa por tipo y se puede buscar y filtrar", async () => {
  await conMateriales("almacen");
  montar("/almacen");
  await screen.findByText("Melamina 18 mm");
  expect(screen.getByRole("tab", { name: /Tableros/ })).toBeTruthy();
  expect(screen.getByRole("tab", { name: /Tubos y perfiles/ })).toBeTruthy();
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "tubo" } });
  await waitFor(() => expect(screen.queryByText("Melamina 18 mm")).toBeNull());
  expect(screen.getByText("Tubo 2x2")).toBeTruthy();
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("tab", { name: /Tableros/ }));
  await waitFor(() => expect(screen.queryByText("Tubo 2x2")).toBeNull());
  expect(screen.getByText("Melamina 18 mm")).toBeTruthy();
});

test("la lista muestra la ubicación y Almacén la edita", async () => {
  const { deps, mel } = await conMateriales("almacen");
  await deps.db.update(material).set({ ubicacion: "estante 3" }).where(eq(material.id, mel));
  montar("/materiales");
  await screen.findByText("estante 3");
  desdeMenu("Editar ubicación");
  fireEvent.input(screen.getByLabelText("Ubicación en almacén"), { target: { value: "estante 7" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar ubicación" }));
  await screen.findByText("estante 7");
  const lista = (await (await fetch("/api/materiales")).json()) as { id: string; ubicacion: string | null }[];
  expect(lista.find((m) => m.id === mel)!.ubicacion).toBe("estante 7");
});

test("Planta ve la ubicación pero no puede editarla", async () => {
  const { deps, mel } = await conMateriales("planta");
  await deps.db.update(material).set({ ubicacion: "estante 3" }).where(eq(material.id, mel));
  montar("/materiales");
  await screen.findByText("estante 3");
  expect(screen.queryByRole("button", { name: /^Más acciones de / })).toBeNull();
});

test("almacén sube el Excel oficial: se carga solo, sin confirmar, y muestra qué quedó", async () => {
  const { readFileSync } = await import("node:fs");
  const bytes = readFileSync(new URL("../../api/rutas/fixtura-almacen.xlsx", import.meta.url));
  await entornoWeb("almacen");
  montar("/almacen");
  const entrada = await screen.findByLabelText("Archivo Excel (.xlsx)");
  const archivo = new File([bytes], "DICIEMBRE.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  fireEvent.change(entrada, { target: { files: [archivo] } });
  await screen.findByText(/Listo, el stock quedó cargado. 3 materiales nuevos/);
  expect(screen.queryByRole("button", { name: /Cargar .* al stock/ })).toBeNull();
  await waitFor(() => expect(screen.getAllByText("BISAGRAS CENTRAL").length).toBeGreaterThan(0));
});

test("almacén agrega a mano un material que no viene en el Excel, con su stock inicial", async () => {
  await entornoWeb("almacen");
  montar("/almacen");
  fireEvent.click(await screen.findByText("Agregar un material nuevo"));
  fireEvent.input(await screen.findByLabelText("Nombre"), { target: { value: "REMACHES POP" } });
  fireEvent.input(screen.getByLabelText("Cantidad inicial (opcional)"), { target: { value: "12" } });
  fireEvent.click(screen.getByRole("button", { name: "Agregar material" }));
  await screen.findByText("Se agregó «REMACHES POP».");
  await waitFor(() => expect(screen.getAllByText("REMACHES POP").length).toBeGreaterThan(0));
});

test("el semáforo marca agotado, stock bajo y pone lo urgente primero", async () => {
  const { deps, mel, tubo } = await conMateriales("almacen");
  await deps.db.insert(stock).values([
    { materialId: mel, color: null, cantidad: 40, actualizadoEn: new Date() },
    { materialId: tubo, color: null, cantidad: 0, actualizadoEn: new Date() },
  ]);
  montar("/almacen");
  await screen.findByText("Agotado");
  const nombres: string[] = screen.getAllByRole("listitem").map((li: HTMLElement) => li.textContent ?? "");
  expect(nombres.findIndex((t: string) => t.includes("Tubo 2x2"))).toBeLessThan(nombres.findIndex((t: string) => t.includes("Melamina 18 mm")));
});

test("los filtros «Bajo mínimo», «Sin ubicación» y «Sin foto» acotan la lista", async () => {
  const { deps, mel, tubo } = await conMateriales("almacen");
  await deps.db.insert(stock).values([
    { materialId: mel, color: null, cantidad: 40, actualizadoEn: new Date() },
    { materialId: tubo, color: null, cantidad: 2, actualizadoEn: new Date() },
  ]);
  await deps.db.update(material).set({ ubicacion: "estante 3" }).where(eq(material.id, mel));
  montar("/almacen");
  await screen.findByText("Melamina 18 mm");
  fireEvent.click(screen.getByRole("button", { name: "Bajo mínimo" }));
  await waitFor(() => expect(screen.queryByText("Melamina 18 mm")).toBeNull());
  expect(screen.getByText("Tubo 2x2")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Bajo mínimo" }));
  fireEvent.click(screen.getByRole("button", { name: "Sin ubicación" }));
  await waitFor(() => expect(screen.queryByText("Melamina 18 mm")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Sin ubicación" }));
  fireEvent.click(screen.getByRole("button", { name: "Sin foto" }));
  await screen.findByText("Melamina 18 mm");
  expect(screen.getByText("Tubo 2x2")).toBeTruthy();
});

test("el interruptor cambia entre Tarjetas y Tabla, con los mismos materiales y filtros", async () => {
  await conMateriales("almacen");
  montar("/almacen");
  await screen.findByText("Melamina 18 mm");
  expect(screen.queryByRole("table")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Tabla" }));
  const tabla = await screen.findByRole("table");
  expect(tabla.textContent).toContain("Melamina 18 mm");
  expect(tabla.textContent).toContain("Tubo 2x2");
  fireEvent.click(screen.getByRole("button", { name: "Sin foto" }));
  expect(screen.getByRole("table").textContent).toContain("Tubo 2x2");
  fireEvent.click(screen.getByRole("button", { name: "Tarjetas" }));
  await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
});

test("en la tabla el formulario de stock se abre bajo la fila", async () => {
  await conMateriales("almacen");
  montar("/almacen");
  await screen.findByText("Melamina 18 mm");
  fireEvent.click(screen.getByRole("button", { name: "Tabla" }));
  fireEvent.click((await screen.findAllByRole("button", { name: "Registrar stock" }))[0]!);
  expect(document.querySelectorAll("tbody form").length).toBe(1);
});

test("un material sin foto muestra el ícono de su tipo, no las iniciales", async () => {
  await conMateriales("almacen");
  montar("/almacen");
  await screen.findByText("Melamina 18 mm");
  expect(screen.queryByText("M1")).toBeNull();
  expect(document.body.textContent).toContain("🪵");
});

test("si otra persona cambió el saldo mientras Almacén lo editaba, se avisa y no se pisa", async () => {
  const { deps, mel } = await conMateriales("almacen");
  await deps.db.insert(stock).values({ materialId: mel, color: "Negro", cantidad: 5, actualizadoEn: new Date() });
  montar("/materiales");
  await screen.findByText(/Negro/);
  fireEvent.click(botonDe("Melamina 18 mm", "Registrar stock"));
  fireEvent.change(screen.getByLabelText("Color"), { target: { value: "Negro" } });
  fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "7" } });
  // mientras tanto, otra persona recibe una compra y el saldo pasa a 9
  await deps.db.update(stock).set({ cantidad: 9, revision: 1 }).where(eq(stock.materialId, mel));
  fireEvent.click(screen.getByRole("button", { name: "Guardar stock" }));
  await screen.findByText(/Otra persona cambió este saldo/);
  expect((await deps.db.select().from(stock))[0]!.cantidad).toBe(9);
  expect(await deps.db.select().from(movimientoStock)).toHaveLength(0);
});

test("el historial explica el saldo y lo ve también quien no puede editar", async () => {
  const { mel } = await conMateriales("almacen");
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  fireEvent.click(botonDe("Melamina 18 mm", "Registrar stock"));
  fireEvent.change(screen.getByLabelText("Color"), { target: { value: "Negro" } });
  fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar stock" }));
  await screen.findByText(/Negro/);
  fireEvent.click(botonDe("Melamina 18 mm", "Historial"));
  await screen.findByText("Por qué tiene este saldo");
  expect(screen.getByText("Ajuste de stock")).toBeTruthy();
  expect(screen.getByText(/Saldo registrado: 5/)).toBeTruthy();
  expect(screen.getByText("Sin saldo anterior")).toBeTruthy();
  expect(mel).toBeTruthy();
});

test("planta puede abrir el historial aunque no pueda registrar stock", async () => {
  await conMateriales("planta");
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  expect(screen.queryByRole("button", { name: "Registrar stock" })).toBeNull();
  fireEvent.click(screen.getAllByRole("button", { name: "Historial" })[0]!);
  await screen.findByText(/Todavía no hay movimientos registrados/);
});
