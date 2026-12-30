import { expect, test } from "bun:test";
import { render } from "@testing-library/react";
import { respuesta, screen, usarDom } from "./prueba";
import { useCarga } from "./useApi";

usarDom();

test("cargar un dato dibuja la pantalla dos veces: mientras carga y con el dato", async () => {
  globalThis.fetch = (async () => respuesta({ nombre: "Colegio" })) as unknown as typeof fetch;
  let dibujos = 0;
  function Pantalla() {
    const { datos, cargando } = useCarga<{ nombre: string }>("/api/x");
    dibujos++;
    return <p>{cargando ? "Cargando…" : datos?.nombre}</p>;
  }
  render(<Pantalla />);
  await screen.findByText("Colegio");
  expect(dibujos).toBe(2);
});
