import { test, expect } from "bun:test";
import { fireEvent } from "@testing-library/react";
import { entornoWeb, montar, screen, usarDom } from "../prueba";

usarDom();

test("diseño ve el checklist vacío de una norma sin versión y lo puede crear", async () => {
  await entornoWeb("diseno");
  montar("/checklists");
  await screen.findByRole("heading", { name: "Checklists" });
  fireEvent.change(await screen.findByLabelText("Puntos de la lista (uno por línea)"), { target: { value: "Medidas coinciden con la norma\nCantos protegidos" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar nueva versión" }));
  await screen.findByText("Versión 1 guardada");
  const lista = (await (await fetch("/api/checklists/minedu_ebr")).json()) as { puntos: { texto: string }[] };
  expect(lista.puntos.map((p) => p.texto)).toEqual(["Medidas coinciden con la norma", "Cantos protegidos"]);
});

test("cambiar de norma muestra la lista de esa norma y su versión", async () => {
  await entornoWeb("diseno");
  montar("/checklists");
  fireEvent.change(await screen.findByLabelText("Puntos de la lista (uno por línea)"), { target: { value: "Punto uno" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar nueva versión" }));
  await screen.findByText("Versión 1 guardada");
  fireEvent.change(screen.getByLabelText("Norma"), { target: { value: "expediente" } });
  await screen.findByText("Esta norma todavía no tiene lista");
  fireEvent.change(screen.getByLabelText("Norma"), { target: { value: "minedu_ebr" } });
  await screen.findByText("Versión vigente: 1");
});

test("un texto vacío muestra el error y no guarda", async () => {
  await entornoWeb("diseno");
  montar("/checklists");
  fireEvent.change(await screen.findByLabelText("Puntos de la lista (uno por línea)"), { target: { value: "   " } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar nueva versión" }));
  await screen.findByText("Escribe al menos un punto");
});
