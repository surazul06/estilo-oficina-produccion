import { test, expect } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { archivo, cambioEstadoItem, material, optimizado, pieza } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";
import type { Rol } from "../../domain/tipos";

usarDom();
const DIA = 24 * 60 * 60 * 1000;

async function pantalla(rol: Rol) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps);
  return { deps, ...f, abrir: () => montar(`/proyectos/${f.proyectoId}/optimizacion`) };
}
const tarjetaDe = async (titulo: string) => (await screen.findByRole("heading", { name: titulo })).closest("section")!;

test("cada material tiene su tarjeta con lo estimado y dice «Sin optimizar» mientras Planta no registre nada", async () => {
  const { abrir } = await pantalla("planta");
  abrir();
  const t = await tarjetaDe("Melamina 18 mm · Haya");
  expect(within(t).getByText("Sin optimizar")).toBeTruthy();
  expect(within(t).getByText(/0[.,]81 plancha/)).toBeTruthy(); // 10 × 0,4225 ÷ 5,246
  expect(within(t).getByText("Sin archivo del resultado")).toBeTruthy();
});

test("una optimización registrada muestra la cantidad, quién y cuándo, el chequeo contra el área de piezas y la imagen del resultado", async () => {
  const { deps, proyectoId, mel, abrir } = await pantalla("planta");
  const [img] = await deps.db.insert(archivo).values({ tipo: "image/png", clave: "corte.png", nombreOriginal: "corte.png", tamanoBytes: 10 }).returning();
  await deps.db.insert(optimizado).values({ proyectoId, materialId: mel, color: "Haya", cantidad: 2, archivoId: img!.id, registradoPor: "usuario-planta" });
  abrir();
  const t = await tarjetaDe("Melamina 18 mm · Haya");
  await within(t).findByText(/2 plancha/);
  expect(within(t).getByText("Vigente")).toBeTruthy();
  expect(within(t).getByText(/Mínimo teórico/)).toBeTruthy();
  expect(within(t).getByText(/Utilización/)).toBeTruthy();
  expect(within(t).getByAltText("Resultado de la optimización de Melamina 18 mm")).toBeTruthy();
});

test("un resultado en PDF se ofrece como enlace", async () => {
  const { deps, proyectoId, mel, abrir } = await pantalla("planta");
  const [pdf] = await deps.db.insert(archivo).values({ tipo: "application/pdf", clave: "corte.pdf", nombreOriginal: "sketchcut.pdf", tamanoBytes: 10 }).returning();
  await deps.db.insert(optimizado).values({ proyectoId, materialId: mel, color: "Haya", cantidad: 2, archivoId: pdf!.id, registradoPor: "usuario-planta" });
  abrir();
  const t = await tarjetaDe("Melamina 18 mm · Haya");
  expect(await within(t).findByRole("link", { name: /sketchcut\.pdf/ })).toBeTruthy();
});

test("Planta registra el optimizado desde aquí y la tarjeta lo refleja", async () => {
  const { abrir } = await pantalla("planta");
  abrir();
  const t = await tarjetaDe("Melamina 18 mm · Haya");
  fireEvent.click(within(t).getByRole("button", { name: "Registrar optimizado" }));
  fireEvent.change(screen.getByLabelText("Cantidad optimizada"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar optimizado" }));
  await waitFor(() => expect(within(t).getByText("Vigente")).toBeTruthy());
});

test("un optimizado por debajo del mínimo teórico avisa en su tarjeta", async () => {
  const { abrir } = await pantalla("planta");
  abrir();
  const t = await tarjetaDe("Melamina 18 mm · Haya");
  fireEvent.click(within(t).getByRole("button", { name: "Registrar optimizado" }));
  fireEvent.change(screen.getByLabelText("Cantidad optimizada"), { target: { value: "0.5" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar optimizado" }));
  await within(t).findByText(/por debajo del mínimo teórico/i);
});

test("un optimizado viejo (cambiaron los ítems aprobados después) se marca desactualizado", async () => {
  const { deps, proyectoId, mel, aprobado, abrir } = await pantalla("planta");
  await deps.db.insert(optimizado).values({ proyectoId, materialId: mel, color: "Haya", cantidad: 2, registradoPor: "usuario-planta", registradoEn: new Date(Date.now() - 2 * DIA) });
  await deps.db.insert(cambioEstadoItem).values({ itemId: aprobado, desde: "por_revisar", hacia: "aprobado_tecnico", usuarioId: "usuario-diseno", creadoEn: new Date(Date.now() - DIA) });
  abrir();
  const t = await tarjetaDe("Melamina 18 mm · Haya");
  await within(t).findByText("Desactualizado");
});

test("Planta puede registrar el optimizado de un material sin cálculo (tubo a mano)", async () => {
  const { deps, tubo, abrir } = await pantalla("planta");
  await deps.db.update(pieza).set({ consumoPorUnidad: null }).where(eq(pieza.materialId, tubo));
  abrir();
  await tarjetaDe("Melamina 18 mm · Haya");
  fireEvent.click(screen.getByRole("button", { name: "Registrar optimizado de otro material" }));
  fireEvent.change(screen.getByLabelText("Material"), { target: { value: tubo } });
  fireEvent.change(screen.getByLabelText("Color"), { target: { value: "Negro" } });
  fireEvent.change(screen.getByLabelText("Cantidad optimizada"), { target: { value: "18" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar optimizado" }));
  const t = await tarjetaDe("Tubo 1 pulgada · Negro");
  await within(t).findByText("Vigente");
  expect(within(t).getByText(/18 barra/)).toBeTruthy();
});

test("Ventas ve la optimización pero no puede registrar", async () => {
  const { abrir } = await pantalla("ventas");
  abrir();
  await tarjetaDe("Melamina 18 mm · Haya");
  expect(screen.queryByRole("button", { name: "Registrar optimizado" })).toBeNull();
});

test("hay un enlace de vuelta al requerimiento", async () => {
  const { proyectoId, abrir } = await pantalla("planta");
  abrir();
  await tarjetaDe("Melamina 18 mm · Haya");
  expect(screen.getByRole("link", { name: "Requerimiento de materiales" }).getAttribute("href")).toBe(`/proyectos/${proyectoId}/requerimiento`);
});

test("la optimización lista los materiales y accesorios de cada ítem aprobado con su stock y la foto", async () => {
  const { deps, proyectoId, reg } = await pantalla("planta");
  const [a] = await deps.db.insert(archivo).values({ tipo: "image/webp", clave: "regaton.webp", nombreOriginal: "regaton.webp", tamanoBytes: 5 }).returning();
  await deps.db.update(material).set({ imagenArchivoId: a!.id }).where(eq(material.id, reg));
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  montar(`/proyectos/${proyectoId}/optimizacion`);
  const zona = await screen.findByRole("region", { name: "Materiales y accesorios por ítem" });
  await within(zona).findByText("Regatón de PVC");
  expect(within(zona).getByRole("link", { name: "Mesa CPU aula 1" })).toBeTruthy();
  expect(within(zona).queryByText("Mesa CPU aula 2")).toBeNull(); // por revisar: no es aprobado
  expect(within(zona).getAllByText("Sin dato de stock").length).toBe(3);
  await waitFor(() => expect(within(zona).getByAltText("Imagen de Regatón de PVC")).toBeTruthy());
});

test("con stock insuficiente la optimización muestra cuánto falta de cada material", async () => {
  const { deps, proyectoId, reg } = await pantalla("planta");
  const { stock } = await import("../../db/schema");
  await deps.db.insert(stock).values({ materialId: reg, color: "Negro", cantidad: 12, actualizadoEn: new Date() });
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  montar(`/proyectos/${proyectoId}/optimizacion`);
  await screen.findByText("Faltan 28"); // 40 regatones necesarios − 12
});
