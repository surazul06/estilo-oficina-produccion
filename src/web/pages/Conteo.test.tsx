import { test, expect } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { material, movimientoStock, stock } from "../../db/schema";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

async function conMaterial(rol: "almacen" | "planta" = "almacen") {
  const { deps } = await entornoWeb(rol);
  const [m] = await deps.db.insert(material).values({ nombre: "Melamina 18 mm", tipo: "tablero", unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5 }).returning();
  await deps.db.insert(stock).values({ materialId: m!.id, color: "Negro", cantidad: 5, actualizadoEn: new Date() });
  return { deps, id: m!.id };
}
const escribir = (valor: string) => fireEvent.input(screen.getByRole("spinbutton"), { target: { value: valor } });

test("contar, revisar la diferencia y registrar", async () => {
  const { deps, id } = await conMaterial();
  montar("/almacen/conteo");
  await screen.findByText("Melamina 18 mm (Negro)");
  escribir("3");
  fireEvent.click(screen.getByRole("button", { name: "Revisar diferencias" }));
  expect(screen.getByText("5 → 3 plancha")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Registrar conteo" }));
  await screen.findByText(/Conteo registrado: 1 filas/);
  expect((await deps.db.select().from(stock).where(eq(stock.materialId, id)))[0]!.cantidad).toBe(3);
  expect((await deps.db.select().from(movimientoStock))[0]!.tipo).toBe("conteo");
});

test("una fracción en una unidad entera no pasa a revisión", async () => {
  await conMaterial();
  montar("/almacen/conteo");
  await screen.findByText("Melamina 18 mm (Negro)");
  escribir("2.5");
  fireEvent.click(screen.getByRole("button", { name: "Revisar diferencias" }));
  await screen.findByText(/se cuenta en planchas completas/);
});

test("si el saldo cambió, avisa y no pisa el cambio", async () => {
  const { deps, id } = await conMaterial();
  montar("/almacen/conteo");
  await screen.findByText("Melamina 18 mm (Negro)");
  escribir("3");
  await deps.db.update(stock).set({ cantidad: 9, revision: 1 }).where(eq(stock.materialId, id));
  fireEvent.click(screen.getByRole("button", { name: "Revisar diferencias" }));
  fireEvent.click(screen.getByRole("button", { name: "Registrar conteo" }));
  await screen.findByText(/cambió mientras contabas/);
  await waitFor(() => expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe(""));
  expect((await deps.db.select().from(stock))[0]!.cantidad).toBe(9);
});

test("planta no puede contar", async () => {
  await conMaterial("planta");
  montar("/almacen/conteo");
  await screen.findByText("El conteo lo registran Almacén y Compras.");
});
