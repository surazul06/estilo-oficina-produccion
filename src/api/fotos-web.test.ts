import { afterEach, expect, test } from "bun:test";
import { buscadorDeEntorno, buscadorGoogle, urlDeFotoValida } from "./fotos-web";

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

test("la búsqueda con Google pide imágenes del producto y se queda con las miniaturas válidas", async () => {
  let pedido = "";
  globalThis.fetch = (async (u: RequestInfo | URL) => {
    pedido = String(u);
    return Response.json({ items: [
      { title: "Pintura aerosol blanco", displayLink: "tienda.pe", image: { thumbnailLink: MINIATURA } },
      { title: "Sin miniatura", displayLink: "x.com", image: {} },
      { title: "Ajena", displayLink: "x.com", image: { thumbnailLink: "https://otro.com/a.jpg" } },
    ] });
  }) as typeof fetch;
  const r = await buscadorGoogle("CLAVE", "CX").buscar("pintura aerosol blanco");
  expect(r).toEqual([{ url: MINIATURA, titulo: "Pintura aerosol blanco", fuente: "tienda.pe" }]);
  const u = new URL(pedido);
  expect(u.searchParams.get("searchType")).toBe("image");
  expect(u.searchParams.get("cx")).toBe("CX");
  expect(u.searchParams.get("q")).toBe("pintura aerosol blanco");
});

test("sin GOOGLE_CSE_KEY y GOOGLE_CSE_CX se usa Openverse; con ambas, Google", async () => {
  const pedidos: string[] = [];
  globalThis.fetch = (async (u: RequestInfo | URL) => { pedidos.push(String(u)); return Response.json({ results: [], items: [] }); }) as typeof fetch;
  await buscadorDeEntorno({}).buscar("x");
  await buscadorDeEntorno({ GOOGLE_CSE_KEY: "k" }).buscar("x");
  await buscadorDeEntorno({ GOOGLE_CSE_KEY: "k", GOOGLE_CSE_CX: "c" }).buscar("x");
  expect(pedidos.map((p) => new URL(p).host)).toEqual(["api.openverse.org", "api.openverse.org", "www.googleapis.com"]);
});

test("si Google rechaza la clave, el error dice qué respondió Google", async () => {
  globalThis.fetch = (async (_u: RequestInfo | URL) => Response.json({ error: { message: "Custom Search API has not been used in project 123 before or it is disabled." } }, { status: 403 })) as typeof fetch;
  await expect(buscadorGoogle("CLAVE", "CX").buscar("x")).rejects.toThrow(/Google respondió 403: Custom Search API has not been used/);
});
