import { expect, test } from "bun:test";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { screen, usarDom } from "../prueba";
import { ControlUnidades } from "./ControlUnidades";

usarDom();

test("dos toques seguidos de «+1» se guardan en orden: el segundo espera a que termine el primero", async () => {
  const enviados: number[] = [];
  const terminar: (() => void)[] = [];
  render(<ControlUnidades terminadas={0} cantidad={10} nombre="Mesa" puedeCambiar alCambiar={(n) => { enviados.push(n); return new Promise<void>((ok) => terminar.push(ok)); }} />);
  fireEvent.click(screen.getByRole("button", { name: "Sumar una unidad terminada de Mesa" }));
  fireEvent.click(screen.getByRole("button", { name: "Sumar una unidad terminada de Mesa" }));
  screen.getByText("2 de 10 terminadas"); // la pantalla no espera al servidor
  await waitFor(() => expect(enviados).toEqual([1]));
  await new Promise((r) => setTimeout(r, 20));
  expect(enviados).toEqual([1]);
  terminar[0]!();
  await waitFor(() => expect(enviados).toEqual([1, 2]));
  terminar[1]!();
});
