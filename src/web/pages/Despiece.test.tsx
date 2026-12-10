import { test, expect } from "bun:test";
import { within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { itemProyecto, pieza } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";
import type { Rol } from "../../domain/tipos";

usarDom();

async function pantalla(rol: Rol, opciones: { fotoModelo?: boolean } = {}) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps, opciones);
  return { deps, ...f, abrir: (itemId = f.aprobado) => montar(`/proyectos/${f.proyectoId}/items/${itemId}/despiece`) };
}
const seccion = async (nombre: string) => (await screen.findByRole("region", { name: nombre }));

test("el despiece del ítem lista cada pieza de melamina con material, color, cantidades y medidas", async () => {
  const { abrir } = await pantalla("diseno");
  abrir();
  await screen.findByRole("heading", { name: "Despiece de Mesa CPU aula 1" });
  await screen.findByText(/Versión 1 de Mesa CPU 650/);
  const mel = await seccion("Melamina");
  const fila = (await within(mel).findByText("Tablero superior")).closest("tr")!;
  expect(within(fila).getByText("Melamina 18 mm")).toBeTruthy();
  expect(within(fila).getByText("Haya")).toBeTruthy();
  expect(within(fila).getByText("650 × 650 mm")).toBeTruthy();
  expect(within(fila).getByText("10")).toBeTruthy(); // del lote: 1 por unidad × 10
});

test("el metal y los accesorios van en sus propias secciones, con el lote calculado", async () => {
  const { abrir } = await pantalla("diseno");
  abrir();
  const metal = await seccion("Metal");
  const fila = (await within(metal).findByText("Parante")).closest("tr")!;
  expect(within(fila).getByText("Negro")).toBeTruthy();
  expect(within(fila).getByText("40")).toBeTruthy(); // 4 por unidad × 10
  const acc = await seccion("Accesorios");
  expect(within(acc).getByText(/Regatón de PVC/)).toBeTruthy();
  expect(within(acc).getByText(/40 del lote/)).toBeTruthy();
});

test("veta, cantos y notas de la pieza se muestran completos", async () => {
  const { deps, versionId, abrir } = await pantalla("diseno");
  await deps.db.update(pieza).set({ respetarVeta: true, cantoL1: "grueso", cantoA2: "delgado", espesorMm: 18, notas: "Agujero de 35 mm para el pasacables" }).where(eq(pieza.versionModeloId, versionId));
  abrir();
  const fila = (await within(await seccion("Melamina")).findByText("Tablero superior")).closest("tr")!;
  expect(within(fila).getByText("Sí")).toBeTruthy(); // respeta veta
  expect(within(fila).getByText(/Largo 1: grueso/)).toBeTruthy();
  expect(within(fila).getByText(/Ancho 2: delgado/)).toBeTruthy();
  expect(within(fila).getByText("18 mm de espesor")).toBeTruthy();
  expect(within(fila).getByText("Agujero de 35 mm para el pasacables")).toBeTruthy();
});

test("muestra la foto del modelo y la ficha, y no mezcla datos de la optimización", async () => {
  const { abrir } = await pantalla("planta", { fotoModelo: true });
  abrir();
  await screen.findByRole("heading", { name: "Despiece de Mesa CPU aula 1" });
  await screen.findByAltText("Foto de Mesa CPU 650");
  expect(screen.queryByText(/Utilización/)).toBeNull();
  expect(screen.queryByText(/Optimizado/)).toBeNull();
});

test("un ítem sin modelo explica que no hay despiece", async () => {
  const { deps, aprobado, abrir } = await pantalla("diseno");
  await deps.db.update(itemProyecto).set({ versionModeloId: null, versionCongeladaId: null }).where(eq(itemProyecto.id, aprobado));
  abrir();
  await screen.findByText(/todavía no tiene modelo enlazado/);
});

test("hay un enlace de vuelta al ítem", async () => {
  const { proyectoId, aprobado, abrir } = await pantalla("diseno");
  abrir();
  await screen.findByRole("heading", { name: "Despiece de Mesa CPU aula 1" });
  expect(screen.getByRole("link", { name: /Mesa CPU aula 1/ }).getAttribute("href")).toBe(`/proyectos/${proyectoId}/items/${aprobado}`);
});

test("el QR de una etiqueta marca la pieza en el despiece", async () => {
  const { deps, proyectoId, aprobado } = await pantalla("planta");
  const [it] = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, aprobado));
  montar(`/proyectos/${proyectoId}/items/${aprobado}/despiece?pieza=Parante&version=${it!.versionCongeladaId}`);
  const fila = (await screen.findByText(/^Parante/)).closest("tr")!;
  expect(within(fila).getByText(/etiqueta/i)).toBeTruthy();
  expect(screen.queryByText(/versión anterior/i)).toBeNull();
});

test("un QR de otra versión del despiece avisa que la etiqueta es vieja", async () => {
  const { proyectoId, aprobado } = await pantalla("planta");
  montar(`/proyectos/${proyectoId}/items/${aprobado}/despiece?pieza=Parante&version=version-vieja`);
  expect(await screen.findByText(/versión anterior/i)).toBeTruthy();
});
