import { test, expect } from "bun:test";
import { render } from "@testing-library/react";
import { screen, usarDom } from "../prueba";
import { CodigoQR } from "./CodigoQR";

usarDom();

test("dibuja un código QR (imagen vectorial) con una descripción para lectores de pantalla", () => {
  render(<CodigoQR texto="https://estilo.pe/proyectos/1/items/2" etiqueta="Abrir la ficha del ítem" className="h-20 w-20" />);
  const qr = screen.getByRole("img", { name: "Abrir la ficha del ítem" });
  expect(qr.querySelector("svg")).toBeTruthy();
  expect(qr.querySelector("path")!.getAttribute("d")!.length).toBeGreaterThan(200); // los cuadrados del código
});

test("textos distintos dan códigos distintos", () => {
  const a = render(<CodigoQR texto="https://estilo.pe/a" etiqueta="a" />);
  const htmlA = a.container.innerHTML;
  a.unmount();
  const b = render(<CodigoQR texto="https://estilo.pe/b-mucho-mas-largo-que-el-otro" etiqueta="b" />);
  expect(b.container.innerHTML).not.toBe(htmlA);
});
