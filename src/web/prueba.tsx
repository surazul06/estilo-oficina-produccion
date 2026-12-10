// Utilidades solo para pruebas de pantallas.
import { afterAll, afterEach, beforeAll } from "bun:test";
import { cleanup, render, within } from "@testing-library/react";
import globalJsdom from "global-jsdom";
import { MemoryRouter } from "react-router-dom";
import { crearApp } from "../api/app";
import { depsDePrueba } from "../api/prueba";
import type { Rol } from "../domain/tipos";
import { App } from "./App";

/** DOM de jsdom solo mientras corre el archivo de pruebas; así no contamina las pruebas del servidor. */
export function usarDom(): void {
  let limpiar: (() => void) | undefined;
  const eventosDeBun: Record<string, unknown> = {};
  const EVENTOS = ["Event", "CustomEvent"] as const;
  beforeAll(() => {
    for (const n of EVENTOS) eventosDeBun[n] = (globalThis as Record<string, unknown>)[n];
    limpiar = globalJsdom("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
    // `new Event(...)` debe crear eventos de jsdom: los componentes de vidrio los lanzan sobre elementos del DOM.
    const ventana = (globalThis as unknown as { window: Record<string, unknown> }).window;
    for (const n of EVENTOS) (globalThis as Record<string, unknown>)[n] = ventana[n];
  });
  afterEach(() => { cleanup(); sessionStorage.clear(); });
  afterAll(async () => {
    // React 19 agenda trabajo en tareas propias: se deja correr antes de quitar `window`, o fallan «entre pruebas».
    await new Promise((r) => setTimeout(r, 30));
    limpiar?.();
    for (const n of EVENTOS) (globalThis as Record<string, unknown>)[n] = eventosDeBun[n];
  });
}

export const respuesta = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { "content-type": "application/json" } });

/** La pantalla habla con la API real en memoria: sin red y sin simular respuestas. `rol` hace de sesión. */
export async function entornoWeb(rol: Rol | null, config: { accesoAbierto?: boolean } = {}, conAlmacen?: (db: Awaited<ReturnType<typeof depsDePrueba>>["db"]) => Awaited<ReturnType<typeof depsDePrueba>>["almacen"]) {
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30, ...config } });
  if (conAlmacen) deps.almacen = conAlmacen(deps.db);
  const app = crearApp(deps);
  globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    // El almacén falso de las pruebas: la subida directa del archivo "funciona" sin red.
    if (String(entrada).startsWith("https://almacen.falso/subida/")) return new Response(null, { status: 200 });
    const cabeceras = new Headers(init?.headers);
    if (rol) cabeceras.set("x-rol", rol);
    return app.request(String(entrada), { ...init, headers: cabeceras });
  }) as typeof fetch;
  return { deps, app };
}

export function montar(ruta = "/") {
  return render(<MemoryRouter initialEntries={[ruta]}><App /></MemoryRouter>);
}

/** `screen` de testing-library se fija al cargar el módulo (antes de que exista el DOM); este se resuelve al usarse. */
export const screen = new Proxy({} as ReturnType<typeof within>, {
  get: (_t, clave) => (within(document.body) as unknown as Record<string | symbol, unknown>)[clave],
});
