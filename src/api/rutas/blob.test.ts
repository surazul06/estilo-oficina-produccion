import { test, expect } from "bun:test";
import { eq } from "drizzle-orm";
import { crearApp } from "../app";
import { almacenBlob } from "../archivos";
import { depsDePrueba, json } from "../prueba";
import { archivo } from "../../db/schema";

type Opciones = { onBeforeGenerateToken: (p: string, c: string | null, m: boolean) => Promise<Record<string, unknown>>; body: unknown };

/** Simula a Vercel Blob: llama a onBeforeGenerateToken como lo haría la librería y devuelve un token falso. */
const TIPO_POR_EXTENSION: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
/** Por defecto el «almacén» tiene el archivo y con el tipo que se reservó (según la extensión de su nombre). */
const almacenConElArchivo = async (url: string) => ({ contentType: TIPO_POR_EXTENSION[url.split(".").pop()!]! });

async function entorno(config = { accesoAbierto: false }, verificar: (url: string) => Promise<{ contentType: string } | null> = almacenConElArchivo) {
  const capturado: { opciones?: Record<string, unknown>; error?: unknown } = {};
  const manejador = (async (o: Opciones) => {
    const b = o.body as { type: string; payload: { pathname: string; clientPayload: string | null; multipart: boolean } };
    try { capturado.opciones = await o.onBeforeGenerateToken(b.payload.pathname, b.payload.clientPayload, b.payload.multipart); }
    catch (e) { capturado.error = e; throw e; }
    return { type: "blob.generate-client-token", clientToken: "token-de-prueba" };
  }) as never;
  const deps = await depsDePrueba({ config: { liberacionActiva: false, diasStockVigente: 30, ...config } });
  deps.almacen = almacenBlob(deps.db, { token: "t", manejador, verificar });
  return { deps, app: crearApp(deps), capturado };
}
const pedirSubida = async (app: ReturnType<typeof crearApp>, tipo = "application/pdf") =>
  (await (await app.request("/api/archivos/subida", json("diseno", { nombre: "OP.pdf", tipo, tamanoBytes: 1000 }))).json()) as { id: string; modo: string; pathname: string };
const pedirToken = (app: ReturnType<typeof crearApp>, pathname: string, archivoId: string, rol: string | null = "diseno") =>
  app.request("/api/archivos/blob", json(rol, { type: "blob.generate-client-token", payload: { pathname, clientPayload: JSON.stringify({ archivoId }), multipart: false } }));

test("pedir subida con Blob devuelve el modo 'blob' y el nombre del archivo, no una URL de subida", async () => {
  const { app } = await entorno();
  const r = await pedirSubida(app);
  expect(r.modo).toBe("blob");
  expect(r.pathname).toMatch(/^[0-9a-f-]{36}\.pdf$/);
  expect(r.id).toBeTruthy();
});

test("el token se pide con límites: solo el tipo declarado, máximo 25 MB, sin sobrescribir ni sufijo aleatorio", async () => {
  const { app, capturado } = await entorno();
  const s = await pedirSubida(app);
  const r = await pedirToken(app, s.pathname, s.id);
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ type: "blob.generate-client-token", clientToken: "token-de-prueba" });
  expect(capturado.opciones).toMatchObject({ allowedContentTypes: ["application/pdf"], maximumSizeInBytes: 25 * 1024 * 1024, addRandomSuffix: false, allowOverwrite: false });
});

test("no da token para un nombre de archivo distinto del que se reservó (400)", async () => {
  const { app } = await entorno();
  const s = await pedirSubida(app);
  expect((await pedirToken(app, "otro-nombre.pdf", s.id)).status).toBe(400);
});

test("no da token para un archivo que no existe (400)", async () => {
  const { app } = await entorno();
  const s = await pedirSubida(app);
  expect((await pedirToken(app, s.pathname, "no-existe")).status).toBe(400);
});

test("una carga con datos mal formados se rechaza (400)", async () => {
  const { app } = await entorno();
  expect((await app.request("/api/archivos/blob", json("diseno", { hola: 1 }))).status).toBe(400);
});

test("sin sesión (o como visor) no se puede pedir un token de subida", async () => {
  const { app } = await entorno({ accesoAbierto: true });
  const s = await pedirSubida(app);
  expect((await pedirToken(app, s.pathname, s.id, null)).status).toBe(401);
});

test("confirmar guarda la URL del archivo subido y luego sirve para leerlo", async () => {
  const { app, deps } = await entorno();
  const s = await pedirSubida(app);
  const url = `https://abc123.public.blob.vercel-storage.com/${s.pathname}`;
  expect((await app.request(`/api/archivos/${s.id}/confirmar`, json("diseno", { url }))).status).toBe(200);
  const leido = (await (await app.request(`/api/archivos/${s.id}/url`, { headers: { "x-rol": "planta" } })).json()) as { url: string; tipo: string };
  expect(leido).toMatchObject({ url, tipo: "application/pdf" });
  expect((await deps.db.select().from(archivo).where(eq(archivo.id, s.id)))[0]!.url).toBe(url);
});

test("confirmar rechaza URLs que no son de Vercel Blob, de otro archivo o sin https (400)", async () => {
  const { app } = await entorno();
  const s = await pedirSubida(app);
  const confirmar = (url: string) => app.request(`/api/archivos/${s.id}/confirmar`, json("diseno", { url }));
  expect((await confirmar(`https://sitio-malicioso.example/${s.pathname}`)).status).toBe(400);
  expect((await confirmar(`https://abc.public.blob.vercel-storage.com/otro.pdf`)).status).toBe(400);
  expect((await confirmar(`http://abc.public.blob.vercel-storage.com/${s.pathname}`)).status).toBe(400);
  expect((await confirmar(`https://blob.vercel-storage.com.malo.example/${s.pathname}`)).status).toBe(400);
});

test("una vez confirmado, la URL no se puede cambiar (409)", async () => {
  const { app } = await entorno();
  const s = await pedirSubida(app);
  const url = `https://abc.public.blob.vercel-storage.com/${s.pathname}`;
  await app.request(`/api/archivos/${s.id}/confirmar`, json("diseno", { url }));
  expect((await app.request(`/api/archivos/${s.id}/confirmar`, json("diseno", { url }))).status).toBe(409);
});

test("un archivo subido pero aún sin confirmar no tiene URL de lectura (409), en vez de devolver una vacía", async () => {
  const { app } = await entorno();
  const s = await pedirSubida(app);
  const r = await app.request(`/api/archivos/${s.id}/url`, { headers: { "x-rol": "planta" } });
  expect(r.status).toBe(409);
});

test("las fotos y planos de modelos usan la URL guardada del archivo", async () => {
  const { app, deps } = await entorno();
  const s = await pedirSubida(app, "image/png");
  const url = `https://abc.public.blob.vercel-storage.com/${s.pathname}`;
  await app.request(`/api/archivos/${s.id}/confirmar`, json("diseno", { url }));
  const m = (await (await app.request("/api/modelos", json("diseno", { codigo: "X", nombre: "X", categoria: "mesa" }))).json()) as { id: string };
  expect((await app.request(`/api/modelos/${m.id}/imagen`, json("diseno", { archivoId: s.id }, "PUT"))).status).toBe(200);
  const lista = (await (await app.request("/api/modelos", { headers: { "x-rol": "planta" } })).json()) as { imagenUrl: string | null }[];
  expect(lista[0]!.imagenUrl).toBe(url);
  void deps;
});

test("confirmar exige que el archivo exista de verdad en NUESTRO almacén: una URL de otro almacén o de una subida que no ocurrió se rechaza", async () => {
  const { app, deps } = await entorno({ accesoAbierto: false }, async () => null);
  const s = await pedirSubida(app);
  const url = `https://ajeno.public.blob.vercel-storage.com/${s.pathname}`;
  const r = await app.request(`/api/archivos/${s.id}/confirmar`, json("diseno", { url }));
  expect(r.status).toBe(400);
  expect(((await r.json()) as { error: string }).error).toMatch(/no encuentro ese archivo/i);
  expect((await deps.db.select().from(archivo).where(eq(archivo.id, s.id)))[0]!.url).toBeNull();
});

test("confirmar rechaza un archivo cuyo tipo en el almacén no es el que se reservó", async () => {
  const { app } = await entorno({ accesoAbierto: false }, async () => ({ contentType: "text/html" }));
  const s = await pedirSubida(app);
  const r = await app.request(`/api/archivos/${s.id}/confirmar`, json("diseno", { url: `https://abc.public.blob.vercel-storage.com/${s.pathname}` }));
  expect(r.status).toBe(400);
});

test("V11.0 · solo una sesión puede leer el contenido confirmado del almacén privado", async () => {
  const { deps } = await entorno({ accesoAbierto: true });
  const leidos: string[] = [];
  deps.almacen = almacenBlob(deps.db, {
    token: "prueba", privado: true, verificar: almacenConElArchivo,
    leerPrivado: async (clave) => {
      leidos.push(clave);
      return new Response("%PDF-prueba").body;
    },
  });
  const app = crearApp(deps);
  const s = await pedirSubida(app);
  expect(s).toMatchObject({ acceso: "private" });
  const ruta = "/api/archivos/blob/privado/" + s.pathname;
  const perfil = { headers: { "x-rol": "planta" } };
  expect((await app.request(ruta, perfil)).status).toBe(404);
  const confirmar = (host: string) => app.request("/api/archivos/" + s.id + "/confirmar", json("diseno", { url: "https://abc." + host + ".blob.vercel-storage.com/" + s.pathname }));
  expect((await confirmar("public")).status).toBe(400);
  expect((await confirmar("private")).ok).toBe(true);
  const info = await app.request("/api/archivos/" + s.id + "/url", perfil);
  expect(await info.json()).toMatchObject({ url: ruta });
  expect((await app.request(ruta)).status).toBe(401);
  expect((await app.request(ruta, { method: "HEAD" })).status).toBe(401);
  expect(leidos).toEqual([]);
  const res = await app.request(ruta, perfil);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(res.headers.get("Content-Type")).toBe("application/pdf");
  expect(await res.text()).toBe("%PDF-prueba");
  expect(leidos).toEqual([s.pathname]);
});
