import { test, expect } from "bun:test";
import { fireEvent, render } from "@testing-library/react";
import { screen, usarDom } from "../prueba";
import { ImagenAmpliable } from "./ImagenAmpliable";

usarDom();

const montar = () => render(<ImagenAmpliable src="https://almacen.falso/mesa.jpg" alt="Foto de Mesa CPU" className="h-12 w-12" />);

test("muestra la miniatura y no la versión grande hasta que se pulsa", () => {
  montar();
  expect(screen.getByAltText("Foto de Mesa CPU")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("al pulsar se abre la imagen en grande, con enlace para abrirla aparte", () => {
  montar();
  fireEvent.click(screen.getByRole("button", { name: "Ampliar Foto de Mesa CPU" }));
  const dialogo = screen.getByRole("dialog", { name: "Foto de Mesa CPU" });
  expect(dialogo).toBeTruthy();
  expect(screen.getAllByAltText("Foto de Mesa CPU").length).toBe(2); // miniatura + grande
  expect((screen.getByRole("link", { name: "Abrir en otra pestaña" }) as HTMLAnchorElement).href).toBe("https://almacen.falso/mesa.jpg");
});

test("se cierra con el botón Cerrar, con Escape y al pulsar fuera de la imagen", () => {
  montar();
  const abrir = () => fireEvent.click(screen.getByRole("button", { name: "Ampliar Foto de Mesa CPU" }));
  abrir();
  fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  abrir();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  abrir();
  fireEvent.click(screen.getByTestId("fondo-imagen"));
  expect(screen.queryByRole("dialog")).toBeNull();
});
