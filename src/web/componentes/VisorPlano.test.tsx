import { test, expect } from "bun:test";
import { fireEvent, render } from "@testing-library/react";
import { screen, usarDom } from "../prueba";
import { VisorPlano } from "./VisorPlano";

usarDom();

test("un PDF se muestra en un marco, en la página pedida", () => {
  render(<VisorPlano url="https://almacen.falso/plano.pdf" tipo="application/pdf" pagina={3} nombre="plano.pdf" />);
  const marco = screen.getByTitle("Plano plano.pdf") as HTMLIFrameElement;
  expect(marco.getAttribute("src")).toBe("https://almacen.falso/plano.pdf#page=3");
});

test("un PDF sin página pedida abre en la primera", () => {
  render(<VisorPlano url="https://almacen.falso/plano.pdf" tipo="application/pdf" nombre="plano.pdf" />);
  expect(screen.getByTitle("Plano plano.pdf").getAttribute("src")).toBe("https://almacen.falso/plano.pdf");
});

test("una imagen se muestra con zoom: acercar, alejar y restablecer", () => {
  render(<VisorPlano url="https://almacen.falso/foto.jpg" tipo="image/jpeg" nombre="foto.jpg" />);
  const img = screen.getByAltText("Plano foto.jpg") as HTMLImageElement;
  expect(img.style.width).toBe("100%");
  fireEvent.click(screen.getByRole("button", { name: "Acercar" }));
  expect(img.style.width).toBe("150%");
  fireEvent.click(screen.getByRole("button", { name: "Acercar" }));
  expect(img.style.width).toBe("200%");
  fireEvent.click(screen.getByRole("button", { name: "Alejar" }));
  expect(img.style.width).toBe("150%");
  fireEvent.click(screen.getByRole("button", { name: "Restablecer zoom" }));
  expect(img.style.width).toBe("100%");
});

test("el zoom tiene un máximo y un mínimo", () => {
  render(<VisorPlano url="https://almacen.falso/foto.jpg" tipo="image/png" nombre="foto.png" />);
  const img = screen.getByAltText("Plano foto.png") as HTMLImageElement;
  for (let i = 0; i < 20; i++) fireEvent.click(screen.getByRole("button", { name: "Acercar" }));
  expect(img.style.width).toBe("400%");
  for (let i = 0; i < 20; i++) fireEvent.click(screen.getByRole("button", { name: "Alejar" }));
  expect(img.style.width).toBe("50%");
});

test("sin archivo explica que no hay plano en vez de quedar en blanco", () => {
  render(<VisorPlano url={null} tipo={null} nombre={null} />);
  expect(screen.getByText("Este ítem no tiene plano adjunto")).toBeTruthy();
});

test("un PDF también ofrece abrirlo en otra pestaña (para verlo grande en el celular)", () => {
  render(<VisorPlano url="https://almacen.falso/plano.pdf" tipo="application/pdf" nombre="plano.pdf" />);
  const enlace = screen.getByRole("link", { name: "Abrir en otra pestaña" }) as HTMLAnchorElement;
  expect(enlace.getAttribute("href")).toBe("https://almacen.falso/plano.pdf");
  expect(enlace.getAttribute("target")).toBe("_blank");
});
