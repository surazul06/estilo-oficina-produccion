import { test, expect } from "bun:test";
import { mkdtemp, readdir, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crearApp } from "../app";
import { almacenLocal } from "../archivos";
import { depsDePrueba, json } from "../prueba";
import { archivo } from "../../db/schema";

const MB = 1024 * 1024;
const subida = (nombre: string, tipo: string, tamanoBytes: number) => ({ nombre, tipo, tamanoBytes });

test("acepta un PDF de 3 MB y devuelve dónde subirlo", async () => {
  const deps = await depsDePrueba();
  const res = await crearApp(deps).request("/api/archivos/subida", json("diseno", subida("plano.pdf", "application/pdf", 3 * MB)));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ id: expect.any(String), url: expect.stringContaining("http"), metodo: "PUT" });
  expect((await deps.db.select().from(archivo)).length).toBe(1);
});

test("rechaza un ejecutable (415) y no deja registro", async () => {
  const deps = await depsDePrueba();
  const res = await crearApp(deps).request("/api/archivos/subida", json("diseno", subida("virus.exe", "application/x-msdownload", 1000)));
  expect(res.status).toBe(415);
  expect((await deps.db.select().from(archivo)).length).toBe(0);
});

test("rechaza un PDF de 40 MB (413)", async () => {
  const res = await crearApp(await depsDePrueba()).request("/api/archivos/subida", json("diseno", subida("grande.pdf", "application/pdf", 40 * MB)));
  expect(res.status).toBe(413);
});

test("rechaza tamaños 0, negativos o decimales (400)", async () => {
  const app = crearApp(await depsDePrueba());
  for (const tamano of [0, -5, 10.5]) {
    expect((await app.request("/api/archivos/subida", json("diseno", subida("a.pdf", "application/pdf", tamano)))).status).toBe(400);
  }
});

test("sin sesión → 401", async () => {
  const res = await crearApp(await depsDePrueba()).request("/api/archivos/subida", json(null, subida("a.pdf", "application/pdf", 1000)));
  expect(res.status).toBe(401);
});

test("la clave no contiene el nombre original ni '..' y la extensión sale del tipo", async () => {
  const deps = await depsDePrueba();
  await crearApp(deps).request("/api/archivos/subida", json("diseno", subida("../../etc/passwd.exe", "application/pdf", 1000)));
  const [fila] = await deps.db.select().from(archivo);
  expect(fila!.clave).toMatch(/^[0-9a-f-]{36}\.pdf$/);
  expect(fila!.nombreOriginal).toBe("passwd.exe");
});

test("un id de archivo inexistente → 404", async () => {
  expect((await crearApp(await depsDePrueba()).request("/api/archivos/no-existe/url", { headers: { "x-rol": "planta" } })).status).toBe(404);
});

test("almacenamiento local: se sube un archivo, se lee igual y su URL de lectura funciona", async () => {
  const dir = await mkdtemp(join(tmpdir(), "archivos-"));
  const app = crearApp(await depsDePrueba({ almacen: almacenLocal(dir) }));
  const { id, url } = (await (await app.request("/api/archivos/subida", json("diseno", subida("plano.pdf", "application/pdf", 5)))).json()) as { id: string; url: string };
  const bytes = new Uint8Array([37, 80, 68, 70, 45]);
  const put = await app.request(url, { method: "PUT", headers: { "x-rol": "diseno", "content-type": "application/pdf" }, body: bytes as unknown as BodyInit });
  expect(put.status).toBe(200);
  const lectura = (await (await app.request(`/api/archivos/${id}/url`, { headers: { "x-rol": "planta" } })).json()) as { url: string };
  const leido = await app.request(lectura.url, { headers: { "x-rol": "planta" } });
  expect(leido.status).toBe(200);
  expect(new Uint8Array(await leido.arrayBuffer())).toEqual(bytes);
});

test("almacenamiento local: una clave con '..' no sale de la carpeta", async () => {
  const dir = await mkdtemp(join(tmpdir(), "archivos-"));
  const app = crearApp(await depsDePrueba({ almacen: almacenLocal(dir) }));
  const res = await app.request("/api/archivos/local/..%2F..%2Fetc%2Fpasswd", { headers: { "x-rol": "planta" } });
  expect([400, 404]).toContain(res.status);
});

test("almacenamiento local: leer sin sesión → 401", async () => {
  const dir = await mkdtemp(join(tmpdir(), "archivos-"));
  const app = crearApp(await depsDePrueba({ almacen: almacenLocal(dir) }));
  expect((await app.request("/api/archivos/local/0b7d3a52-1111-2222-3333-444444444444.pdf")).status).toBe(401);
});

async function subidaLocal() {
  const dir = await mkdtemp(join(tmpdir(), "archivos-"));
  const app = crearApp(await depsDePrueba({ almacen: almacenLocal(dir) }));
  const { url } = (await (await app.request("/api/archivos/subida", json("diseno", subida("plano.pdf", "application/pdf", 5)))).json()) as { url: string };
  const subir = (bytes: Uint8Array) => app.request(url, { method: "PUT", headers: { "x-rol": "diseno", "content-type": "application/pdf" }, body: bytes as unknown as BodyInit });
  return { subir };
}

test("almacenamiento local: un contenido que no es un PDF real se rechaza aunque la clave termine en .pdf", async () => {
  const { subir } = await subidaLocal();
  expect((await subir(new TextEncoder().encode("MZ-ejecutable"))).status).toBe(400);
});

test("almacenamiento local: una clave ya usada no se puede sobrescribir", async () => {
  const { subir } = await subidaLocal();
  const pdf = new Uint8Array([37, 80, 68, 70, 45]);
  expect((await subir(pdf)).status).toBe(200);
  expect((await subir(pdf)).status).toBe(409);
});

test("almacenamiento local: un enlace simbólico dentro de la carpeta no deja leer fuera de ella", async () => {
  const dir = await mkdtemp(join(tmpdir(), "archivos-"));
  const fuera = join(await mkdtemp(join(tmpdir(), "fuera-")), "secreto.pdf");
  await writeFile(fuera, "%PDF-secreto");
  const clave = "0b7d3a52-1111-2222-3333-444444444444.pdf";
  await symlink(fuera, join(dir, clave));
  const app = crearApp(await depsDePrueba({ almacen: almacenLocal(dir) }));
  expect((await app.request(`/api/archivos/local/${clave}`, { headers: { "x-rol": "planta" } })).status).toBe(404);
});

test("almacenamiento local: la subida no deja archivos temporales y una subida concurrente de la misma clave no pisa la primera", async () => {
  const dir = await mkdtemp(join(tmpdir(), "archivos-"));
  const app = crearApp(await depsDePrueba({ almacen: almacenLocal(dir) }));
  const { url } = (await (await app.request("/api/archivos/subida", json("diseno", subida("plano.pdf", "application/pdf", 5)))).json()) as { url: string };
  const subir = (bytes: Uint8Array) => app.request(url, { method: "PUT", headers: { "x-rol": "diseno", "content-type": "application/pdf" }, body: bytes as unknown as BodyInit });
  const estados = (await Promise.all([subir(new Uint8Array([37, 80, 68, 70, 45, 65])), subir(new Uint8Array([37, 80, 68, 70, 45, 66]))])).map((r) => r.status).sort();
  expect(estados).toEqual([200, 409]);
  expect((await readdir(dir)).length).toBe(1);
});

test("el enlace abierto permite consultar el proyecto pero exige sesión para obtener el adjunto", async () => {
  const deps = await depsDePrueba();
  deps.config.accesoAbierto = true;
  const app = crearApp(deps);
  const res = await app.request("/api/archivos/subida", json("diseno", subida("plano.pdf", "application/pdf", 1024)));
  const { id } = await res.json();
  expect((await app.request("/api/proyectos")).status).toBe(200);
  const ruta = "/api/archivos/" + id + "/url";
  expect((await app.request(ruta)).status).toBe(401);
  expect((await app.request(ruta, { method: "HEAD" })).status).toBe(401);
  expect((await app.request(ruta, { headers: { "x-rol": "diseno" } })).status).toBe(200);
});
