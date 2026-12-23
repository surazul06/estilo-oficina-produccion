import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { material, movimientoStock, stock } from "../../db/schema";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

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
  fireEvent.click(screen.getAllByRole("button", { name: "Foto" })[0]!);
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
  fireEvent.click(screen.getAllByRole("button", { name: "Foto" })[0]!);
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
  expect(screen.getByRole("region", { name: "Tableros" })).toBeTruthy();
  expect(screen.getByRole("region", { name: "Tubos y perfiles" })).toBeTruthy();
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "tubo" } });
  await waitFor(() => expect(screen.queryByText("Melamina 18 mm")).toBeNull());
  expect(screen.getByText("Tubo 2x2")).toBeTruthy();
  fireEvent.input(screen.getByLabelText("Buscar material"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Tableros" }));
  await waitFor(() => expect(screen.queryByText("Tubo 2x2")).toBeNull());
  expect(screen.getByText("Melamina 18 mm")).toBeTruthy();
});

test("la lista muestra la ubicación y Almacén la edita", async () => {
  const { deps, mel } = await conMateriales("almacen");
  await deps.db.update(material).set({ ubicacion: "estante 3" }).where(eq(material.id, mel));
  montar("/materiales");
  await screen.findByText("estante 3");
  fireEvent.click(screen.getAllByRole("button", { name: "Editar ubicación" })[0]!);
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
  expect(screen.queryByRole("button", { name: "Editar ubicación" })).toBeNull();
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

test("si otra persona cambió el saldo mientras Almacén lo editaba, se avisa y no se pisa", async () => {
  const { deps, mel } = await conMateriales("almacen");
  await deps.db.insert(stock).values({ materialId: mel, color: "Negro", cantidad: 5, actualizadoEn: new Date() });
  montar("/materiales");
  await screen.findByText(/Negro/);
  fireEvent.click(screen.getAllByRole("button", { name: "Registrar stock" })[0]!);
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
  fireEvent.click(screen.getAllByRole("button", { name: "Registrar stock" })[0]!);
  fireEvent.change(screen.getByLabelText("Color"), { target: { value: "Negro" } });
  fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar stock" }));
  await screen.findByText(/Negro/);
  fireEvent.click(screen.getAllByRole("button", { name: "Historial" })[0]!);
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
