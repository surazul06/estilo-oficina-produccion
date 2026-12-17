import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { material, stock } from "../../db/schema";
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

test("planta ve el stock pero no puede registrarlo ni importar materiales", async () => {
  await conMateriales("planta");
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  expect(screen.queryByRole("button", { name: "Registrar stock" })).toBeNull();
  expect(screen.queryByLabelText("Importar materiales nuevos (archivo CSV)")).toBeNull();
});

test("la importación CSV muestra las filas con error", async () => {
  await conMateriales();
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  const csv = "nombre,tipo,unidadCompra,unidadConsumo,factorConversion\nPlancha Haya,tablero,plancha,m2,5.2\nMala,tablero,plancha,m2,-1\nOtra,raro,plancha,m2,2\n";
  const archivo = new File([csv], "materiales.csv", { type: "text/csv" });
  fireEvent.change(screen.getByLabelText("Importar materiales nuevos (archivo CSV)"), { target: { files: [archivo] } });
  await screen.findByText(/fila 3/i);
  expect(screen.getByText(/fila 4/i)).toBeTruthy();
  await waitFor(() => expect(screen.getByText("Plancha Haya")).toBeTruthy());
});

test("Almacén sube la foto de un accesorio y se ve en la tabla", async () => {
  await conMateriales("almacen");
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  const foto = new File([new Uint8Array([255, 216, 255])], "melamina.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText("Foto de Melamina 18 mm"), { target: { files: [foto] } });
  const img = await screen.findByAltText("Imagen de Melamina 18 mm");
  expect((img as HTMLImageElement).src).toContain("https://almacen.falso/");
});

test("Planta ve 'Sin foto' pero no puede subirla", async () => {
  await conMateriales("planta");
  montar("/materiales");
  await screen.findByText("Melamina 18 mm");
  expect(screen.getAllByText("Sin foto").length).toBe(2);
  expect(screen.queryByLabelText("Foto de Melamina 18 mm")).toBeNull();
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
