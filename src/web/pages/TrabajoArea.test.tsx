import { test, expect } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { itemProyecto } from "../../db/schema";
import { proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";
import type { Rol } from "../../domain/tipos";

usarDom();

async function pantalla(rol: Rol, opciones: Parameters<typeof proyectoConItems>[1] = {}) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps, opciones);
  montar(`/proyectos/${f.proyectoId}/trabajo`);
  return { deps, ...f };
}

test("por defecto muestra el trabajo de melamina con las cantidades totales del lote", async () => {
  await pantalla("planta");
  await screen.findByRole("heading", { name: "Trabajo por área" });
  const fila = (await screen.findByText("Tablero superior")).closest("li")!;
  expect(within(fila).getByText(/10/)).toBeTruthy(); // 1 por unidad × 10
  expect(screen.queryByText("Parante")).toBeNull();
});

test("al cambiar a metal se ven las piezas y accesorios de metal", async () => {
  await pantalla("planta");
  fireEvent.click(await screen.findByRole("tab", { name: "Metal" }));
  await screen.findByText("Parante");
  expect(screen.getByText("Regatón de PVC")).toBeTruthy();
  expect(within(screen.getByText("Parante").closest("li")!).getByText(/40/)).toBeTruthy(); // 4 × 10
  expect(screen.queryByText("Tablero superior")).toBeNull();
});

test("solo aparecen los ítems aprobados, no los que están por revisar", async () => {
  await pantalla("planta");
  await screen.findAllByText("Mesa CPU aula 1");
  expect(screen.queryByText("Mesa CPU aula 2")).toBeNull();
});

test("cada ítem muestra su foto referencial y enlaza a su ficha", async () => {
  await pantalla("planta", { fotoModelo: true });
  const foto = await screen.findByAltText("Foto de Mesa CPU 650");
  expect((foto as HTMLImageElement).src).toBe("https://almacen.falso/mesa.jpg");
  expect(screen.getAllByRole("link", { name: "Mesa CPU aula 1" }).length).toBeGreaterThanOrEqual(1);
});

const AVANCE = async (proyectoId: string) =>
  ((await (await fetch(`/api/proyectos/${proyectoId}/avance`)).json()) as { items: { areas: { area: string; estado: string; terminadas: number; estaciones: { estacion: string; terminadas: number }[] }[] }[] }).items.flatMap((i) => i.areas);
const ITEM = "Mesa CPU aula 1";

test("el tablero muestra una columna por estación de melamina, con lo terminado en cada una", async () => {
  await pantalla("planta");
  const tablero = within(await screen.findByRole("region", { name: "Tablero de melamina" }));
  for (const e of ["Corte", "Canteado", "Taladrado", "Armado"]) expect(tablero.getByRole("columnheader", { name: e })).toBeTruthy();
  expect(tablero.getAllByText("0/10").length).toBe(4);
});

test("al pasar a metal el tablero muestra las estaciones de metal", async () => {
  await pantalla("planta");
  fireEvent.click(await screen.findByRole("tab", { name: "Metal" }));
  const tablero = within(await screen.findByRole("region", { name: "Tablero de metal" }));
  for (const e of ["Corte", "Soldadura", "Pintura", "Armado"]) expect(tablero.getByRole("columnheader", { name: e })).toBeTruthy();
});

test("Planta suma unidades en una estación, el tablero se actualiza y queda guardado", async () => {
  const { proyectoId } = await pantalla("planta");
  const tablero = within(await screen.findByRole("region", { name: "Tablero de melamina" }));
  await waitFor(() => expect(tablero.getAllByText("0/10").length).toBe(4));
  fireEvent.click(screen.getByRole("button", { name: `Sumar una unidad terminada de ${ITEM} · Corte` }));
  fireEvent.click(await screen.findByRole("button", { name: `Sumar una unidad terminada de ${ITEM} · Corte` }));
  await waitFor(() => expect(tablero.getByText("2/10")).toBeTruthy());
  expect(tablero.getAllByText("0/10").length).toBe(3); // las otras estaciones no se mueven
  const mel = (await AVANCE(proyectoId)).find((x) => x.area === "melamina")!;
  expect(mel.estaciones.find((e) => e.estacion === "corte")!.terminadas).toBe(2);
  expect(mel.estado).toBe("en_proceso");
  await screen.findByText("2 de 10 terminadas"); // el control también muestra ya lo guardado
  fireEvent.click(screen.getByRole("button", { name: `Quitar una unidad terminada de ${ITEM} · Corte` }));
  await waitFor(() => expect(tablero.getByText("1/10")).toBeTruthy());
});

test("«Todas» en una estación la marca completa sin tocar las siguientes, y no deja saltarse la anterior", async () => {
  const { proyectoId } = await pantalla("planta");
  const estacion = async (nombre: string) => (await AVANCE(proyectoId)).find((x) => x.area === "melamina")!.estaciones.find((e) => e.estacion === nombre)!.terminadas;
  fireEvent.click(await screen.findByRole("button", { name: `Marcar todas terminadas de ${ITEM} · Canteado` }));
  await screen.findByText(/no puede tener más unidades que la anterior/); // el corte aún no está: no se puede canteado todo
  expect(await estacion("canteado")).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: `Marcar todas terminadas de ${ITEM} · Corte` }));
  await waitFor(async () => expect(await estacion("corte")).toBe(10));
  fireEvent.click(screen.getByRole("button", { name: `Marcar todas terminadas de ${ITEM} · Canteado` }));
  await waitFor(async () => expect(await estacion("canteado")).toBe(10));
  const mel = (await AVANCE(proyectoId)).find((x) => x.area === "melamina")!;
  expect(mel.estaciones.filter((e) => e.terminadas === 0).length).toBe(2);
});

test("«Marcar toda el área» da por hechas todas las estaciones y el área queda terminada", async () => {
  const { proyectoId } = await pantalla("planta");
  fireEvent.click(await screen.findByRole("button", { name: `Marcar toda el área de ${ITEM}` }));
  const tablero = within(await screen.findByRole("region", { name: "Tablero de melamina" }));
  await waitFor(() => expect(tablero.getAllByText("10/10").length).toBe(4));
  expect((await AVANCE(proyectoId)).find((x) => x.area === "melamina")!.estado).toBe("terminado");
});

test("Planta escribe el número exacto de una estación; uno mayor a la cantidad no se guarda", async () => {
  await pantalla("planta");
  fireEvent.change(await screen.findByLabelText(`Unidades terminadas de ${ITEM} · Corte`), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: `Guardar unidades de ${ITEM} · Corte` }));
  await screen.findByText("7 de 10 terminadas");
  fireEvent.change(screen.getByLabelText(`Unidades terminadas de ${ITEM} · Corte`), { target: { value: "50" } });
  fireEvent.click(screen.getByRole("button", { name: `Guardar unidades de ${ITEM} · Corte` }));
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByText("7 de 10 terminadas")).toBeTruthy(); // el campo tiene máximo 10: el navegador no deja enviar 50
});

test("Ventas ve el tablero y las unidades pero no puede cambiarlas", async () => {
  await pantalla("ventas");
  const tablero = within(await screen.findByRole("region", { name: "Tablero de melamina" }));
  await waitFor(() => expect(tablero.getAllByText("0/10").length).toBe(4));
  expect(screen.queryByRole("button", { name: /Sumar una unidad/ })).toBeNull();
  expect(screen.queryByRole("button", { name: /Marcar toda el área/ })).toBeNull();
});

test("sin ítems aprobados se explica en vez de quedar en blanco", async () => {
  const { deps, aprobado } = await pantalla("planta");
  await deps.db.update(itemProyecto).set({ estado: "por_revisar", versionCongeladaId: null }).where(eq(itemProyecto.id, aprobado));
  fireEvent.click(await screen.findByRole("tab", { name: "Metal" }));
  await screen.findByText(/No hay ítems aprobados con trabajo de metal/);
});

test("un ítem aprobado con el modelo de otro tipo de mueble no aparece como trabajo y se avisa aparte", async () => {
  const { deps } = await entornoWeb("planta");
  const f = await proyectoConItems(deps);
  await deps.db.insert(itemProyecto).values({
    proyectoId: f.proyectoId, descripcion: "ANAQUEL METALICO CON BANDEJAS 80X50X1.80", cantidad: 6, versionModeloId: f.versionId, versionCongeladaId: f.versionId,
    estado: "aprobado_tecnico", colores: { melamina: "Haya", metal: "Negro" },
  });
  montar(`/proyectos/${f.proyectoId}/trabajo`);
  await screen.findByText("Tablero superior");
  const aviso = await screen.findByRole("region", { name: "Ítems sin trabajo por modelo equivocado" });
  expect(within(aviso).getByText(/ANAQUEL METALICO CON BANDEJAS/)).toBeTruthy();
  expect(within(aviso).getByText(/anaquel, pero el modelo asignado es de mesas/)).toBeTruthy();
  expect(screen.queryAllByText(/ANAQUEL METALICO/).length).toBe(1); // solo en el aviso, no en el tablero ni en las tarjetas
});
