import { expect, test } from "bun:test";
import { render } from "@testing-library/react";
import { Suspense } from "react";
import { pantalla } from "./pantalla";
import { screen, usarDom } from "./prueba";

usarDom();

test("una pantalla se descarga al abrirla y, si la descarga falla, se explica y se ofrece recargar", async () => {
  let veces = 0;
  const Buena = pantalla(async () => { veces++; return () => <p>Contenido</p>; });
  const Mala = pantalla(async () => { throw new Error("404"); });
  expect(veces).toBe(0);
  render(<Suspense fallback="Cargando…"><Buena /></Suspense>);
  await screen.findByText("Contenido");
  expect(veces).toBe(1);
  render(<Suspense fallback="Cargando…"><Mala /></Suspense>);
  await screen.findByText(/No se pudo abrir esta pantalla/);
  screen.getByRole("button", { name: "Recargar" });
});
