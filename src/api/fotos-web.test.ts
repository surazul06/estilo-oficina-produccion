import { afterEach, expect, test } from "bun:test";
import { buscadorDeEntorno, buscadorSerper, urlDeFotoValida } from "./fotos-web";

const fetchOriginal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchOriginal; });

const MINIATURA = "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTabc123_-x&s=1";

test("solo se aceptan miniaturas de Google u Openverse como fotos de internet", () => {
  expect(urlDeFotoValida(MINIATURA)).toBe(true);
  expect(urlDeFotoValida("https://api.openverse.org/v1/images/abc/thumb/")).toBe(true);
  expect(urlDeFotoValida("http://encrypted-tbn0.gstatic.com/images?q=tbn:abc")).toBe(false);
  expect(urlDeFotoValida("https://encrypted-tbn0.gstatic.com.malo.com/images?q=1")).toBe(false);
  expect(urlDeFotoValida("https://sitio-ajeno.com/foto.jpg")).toBe(false);
  expect(urlDeFotoValida("http://169.254.169.254/latest")).toBe(false);
});

test("la búsqueda con Serper pide imágenes del producto y se queda con las miniaturas válidas", async () => {
  let pedido: unknown = null;
  globalThis.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
    pedido = { url: String(u), clave: new Headers(init?.headers).get("x-api-key"), cuerpo: JSON.parse(String(init?.body)) };
    return Response.json({ images: [
      { title: "Pintura aerosol blanco", domain: "tienda.pe", thumbnailUrl: MINIATURA },
      { title: "Sin miniatura", domain: "x.com" },
      { title: "Ajena", domain: "x.com", thumbnailUrl: "https://otro.com/a.jpg" },
    ] });
  }) as typeof fetch;
  const r = await buscadorSerper("CLAVE").buscar("pintura aerosol blanco");
  expect(r).toEqual([{ url: MINIATURA, titulo: "Pintura aerosol blanco", fuente: "tienda.pe" }]);
  expect(pedido).toEqual({ url: "https://google.serper.dev/images", clave: "CLAVE", cuerpo: { q: "pintura aerosol blanco", gl: "pe", hl: "es", num: 8 } });
});

test("sin SERPER_API_KEY se usa Openverse; con ella, Serper", async () => {
  const pedidos: string[] = [];
  globalThis.fetch = (async (u: RequestInfo | URL) => { pedidos.push(String(u)); return Response.json({ results: [], images: [] }); }) as typeof fetch;
  await buscadorDeEntorno({}).buscar("x");
  await buscadorDeEntorno({ SERPER_API_KEY: "k" }).buscar("x");
  expect(pedidos.map((p) => new URL(p).host)).toEqual(["api.openverse.org", "google.serper.dev"]);
});

test("si Serper rechaza la clave, el error dice qué respondió", async () => {
  globalThis.fetch = (async (_u: RequestInfo | URL) => Response.json({ message: "Unauthorized." }, { status: 403 })) as typeof fetch;
  await expect(buscadorSerper("CLAVE").buscar("x")).rejects.toThrow(/Serper respondió 403: Unauthorized/);
});
