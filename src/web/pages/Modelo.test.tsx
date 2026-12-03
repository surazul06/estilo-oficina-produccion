import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { material, modelo, pieza, versionModelo } from "../../db/schema";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conVersion(rol: "diseno" | "planta", estado: "borrador" | "validada") {
  const { deps } = await entornoWeb(rol);
  const [mat] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246 }).returning();
  const [tubo] = await deps.db.insert(material).values({ nombre: "Tubo 2x2", tipo: "tubo", unidadCompra: "barra", unidadConsumo: "m", factorConversion: 6 }).returning();
  const [m] = await deps.db.insert(modelo).values({ codigo: "MES-CPU-650", nombre: "Mesa CPU 650", nivel: "secundaria", categoria: "mesa" }).returning();
  const [v] = await deps.db.insert(versionModelo).values({ modeloId: m!.id, numero: 1, estado }).returning();
  await deps.db.insert(pieza).values({ versionModeloId: v!.id, nombre: "Tablero superior", area: "melamina", materialId: mat!.id, largoMm: 1200, anchoMm: 600, cantidadPorUnidad: 1, consumoPorUnidad: 0.72 });
  return { m: m!.id, v: v!.id, tubo: tubo!.id };
}

test("una versión en borrador muestra sus piezas y permite guardar el despiece", async () => {
  const { m } = await conVersion("diseno", "borrador");
  montar(`/modelos/${m}`);
  await screen.findByDisplayValue("Tablero superior");
  expect(screen.getByRole("button", { name: "Guardar despiece" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Validar versión" })).toBeTruthy();
});

test("una versión validada no muestra campos editables ni botones de edición", async () => {
  const { m } = await conVersion("diseno", "validada");
  montar(`/modelos/${m}`);
  await screen.findByText("Tablero superior");
  expect(screen.queryByRole("button", { name: "Guardar despiece" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Validar versión" })).toBeNull();
  expect(screen.queryByDisplayValue("Tablero superior")).toBeNull();
});

test("planta ve el despiece en solo lectura aunque sea un borrador", async () => {
  const { m } = await conVersion("planta", "borrador");
  montar(`/modelos/${m}`);
  await screen.findByText("Tablero superior");
  expect(screen.queryByRole("button", { name: "Validar versión" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Guardar despiece" })).toBeNull();
});

test("guardar el despiece persiste los cambios", async () => {
  const { m, v } = await conVersion("diseno", "borrador");
  montar(`/modelos/${m}`);
  const nombre = await screen.findByDisplayValue("Tablero superior");
  fireEvent.change(nombre, { target: { value: "Tablero principal" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar despiece" }));
  await screen.findByText("Despiece guardado");
  const r = await fetch(`/api/versiones/${v}`);
  expect(((await r.json()) as { piezas: { nombre: string }[] }).piezas[0]!.nombre).toBe("Tablero principal");
});

test("validar la versión la pasa a validada y oculta la edición", async () => {
  const { m } = await conVersion("diseno", "borrador");
  montar(`/modelos/${m}`);
  await screen.findByDisplayValue("Tablero superior");
  fireEvent.click(screen.getByRole("button", { name: "Validar versión" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Guardar despiece" })).toBeNull());
  await screen.findByText(/Validada/);
});

test("agregar una pieza de metal sin consumo es válido", async () => {
  const { m, tubo } = await conVersion("diseno", "borrador");
  montar(`/modelos/${m}`);
  await screen.findByDisplayValue("Tablero superior");
  fireEvent.click(screen.getByRole("button", { name: "Agregar pieza" }));
  const materiales = screen.getAllByLabelText("Material");
  fireEvent.change(materiales[materiales.length - 1]!, { target: { value: tubo } });
  const nombres = screen.getAllByLabelText("Nombre de la pieza");
  fireEvent.change(nombres[nombres.length - 1]!, { target: { value: "Pata" } });
  const areas = screen.getAllByLabelText("Área");
  fireEvent.change(areas[areas.length - 1]!, { target: { value: "metal" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar despiece" }));
  await screen.findByText("Despiece guardado");
});

test("Diseño sube la foto del mueble y se ve en la pantalla", async () => {
  const { m } = await conVersion("diseno", "borrador");
  montar(`/modelos/${m}`);
  await screen.findByText("Sin foto referencial");
  const foto = new File([new Uint8Array([255, 216, 255])], "mesa.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText("Foto del mueble"), { target: { files: [foto] } });
  const img = await screen.findByAltText("Foto de Mesa CPU 650");
  expect((img as HTMLImageElement).src).toContain("https://almacen.falso/");
});

test("Diseño sube el plano de una versión en borrador (PDF) y aparece el enlace", async () => {
  const { m } = await conVersion("diseno", "borrador");
  montar(`/modelos/${m}`);
  await screen.findByText("Todavía no hay plano.");
  const plano = new File([new Uint8Array([37, 80, 68, 70, 45])], "plano.pdf", { type: "application/pdf" });
  fireEvent.change(screen.getByLabelText("Subir plano (PDF o imagen)"), { target: { files: [plano] } });
  await screen.findByText("Ver plano (PDF)");
});

test("Planta no ve los campos para subir foto ni plano", async () => {
  const { m } = await conVersion("planta", "borrador");
  montar(`/modelos/${m}`);
  await screen.findByText("Tablero superior");
  expect(screen.queryByLabelText("Foto del mueble")).toBeNull();
  expect(screen.queryByLabelText("Subir plano (PDF o imagen)")).toBeNull();
});

test("en una versión validada no se puede cambiar el plano", async () => {
  const { m } = await conVersion("diseno", "validada");
  montar(`/modelos/${m}`);
  await screen.findByText("Tablero superior");
  expect(screen.queryByLabelText("Subir plano (PDF o imagen)")).toBeNull();
});

test("Diseño clona el modelo con otro código y llega al modelo nuevo con el despiece copiado", async () => {
  const { m } = await conVersion("diseno", "validada");
  montar(`/modelos/${m}`);
  await screen.findByText("Tablero superior");
  fireEvent.change(screen.getByLabelText("Código del modelo nuevo"), { target: { value: "MES-CPU-800" } });
  fireEvent.change(screen.getByLabelText("Nombre del modelo nuevo"), { target: { value: "Mesa CPU 800" } });
  fireEvent.click(screen.getByRole("button", { name: "Clonar modelo" }));
  await screen.findByRole("heading", { name: "Mesa CPU 800" });
  await screen.findByDisplayValue("Tablero superior"); // la copia queda en borrador y editable
});

test("Planta no ve el formulario para clonar", async () => {
  const { m } = await conVersion("planta", "validada");
  montar(`/modelos/${m}`);
  await screen.findByText("Tablero superior");
  expect(screen.queryByRole("button", { name: "Clonar modelo" })).toBeNull();
});
