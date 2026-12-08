import { test, expect } from "bun:test";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { entornoWeb, respuesta, screen, usarDom } from "../prueba";
import { SubirArchivo } from "./SubirArchivo";

usarDom();

const pdf = () => new File([new Uint8Array([37, 80, 68, 70, 45])], "plano.pdf", { type: "application/pdf" });
const foto = () => new File([new Uint8Array([255, 216, 255])], "mesa.jpg", { type: "image/jpeg" });
const elegir = (archivo: File) => fireEvent.change(screen.getByLabelText("Archivo"), { target: { files: [archivo] } });

test("sube la foto y entrega el id del archivo", async () => {
  await entornoWeb("diseno");
  const recibidos: string[] = [];
  render(<SubirArchivo etiqueta="Archivo" tipos="imagen" alSubir={async (id) => { recibidos.push(id); }} />);
  elegir(foto());
  await screen.findByText("Archivo subido");
  expect(recibidos.length).toBe(1);
  expect(recibidos[0]).toMatch(/[0-9a-f-]{36}/);
});

test("un PDF no se acepta donde se pide una imagen", async () => {
  await entornoWeb("diseno");
  render(<SubirArchivo etiqueta="Archivo" tipos="imagen" alSubir={async () => {}} />);
  elegir(pdf());
  await screen.findByText(/Solo se aceptan imágenes JPEG, PNG o WebP/);
});

test("un PDF sí se acepta donde se piden planos", async () => {
  await entornoWeb("diseno");
  render(<SubirArchivo etiqueta="Archivo" tipos="plano" alSubir={async () => {}} />);
  elegir(pdf());
  await screen.findByText("Archivo subido");
});

test("un archivo de más de 25 MB se rechaza sin llamar al servidor", async () => {
  await entornoWeb("diseno");
  let llamadas = 0;
  const antes = globalThis.fetch;
  globalThis.fetch = (async (...a: Parameters<typeof fetch>) => { llamadas++; return antes(...a); }) as unknown as typeof fetch;
  render(<SubirArchivo etiqueta="Archivo" tipos="plano" alSubir={async () => {}} />);
  const grande = new File([new Uint8Array(1)], "grande.pdf", { type: "application/pdf" });
  Object.defineProperty(grande, "size", { value: 26 * 1024 * 1024 });
  elegir(grande);
  await screen.findByText("El archivo supera el máximo de 25 MB");
  expect(llamadas).toBe(0);
});

test("si el servidor rechaza la subida se muestra el motivo en español", async () => {
  await entornoWeb("diseno");
  globalThis.fetch = (async () => respuesta({ error: "No tienes permiso para hacer esto" }, 403)) as unknown as typeof fetch;
  render(<SubirArchivo etiqueta="Archivo" tipos="imagen" alSubir={async () => {}} />);
  elegir(foto());
  await screen.findByText("No tienes permiso para hacer esto");
});

test("si alSubir falla (por ejemplo al vincular la foto) se muestra ese error", async () => {
  await entornoWeb("diseno");
  render(<SubirArchivo etiqueta="Archivo" tipos="imagen" alSubir={async () => { throw new Error("No se pudo vincular la foto"); }} />);
  elegir(foto());
  await waitFor(() => expect(screen.getByText("No se pudo vincular la foto")).toBeTruthy());
});

import { eq } from "drizzle-orm";
import { almacenBlob } from "../../api/archivos";
import { archivo } from "../../db/schema";
import { usarSubidaABlob } from "../subida";

// Sin internet: el «almacén» responde que el archivo existe y es un PDF (lo único que estas pruebas suben).
const conBlob = (db: Parameters<typeof almacenBlob>[0]) => almacenBlob(db, { token: "t", verificar: async () => ({ contentType: "application/pdf" }) });

test("con Vercel Blob sube directo con el cliente de Blob y confirma la dirección en la API", async () => {
  const { deps } = await entornoWeb("diseno", {}, conBlob);
  const llamadas: { pathname: string; tipo: string; id: string }[] = [];
  usarSubidaABlob(async (pathname, a, id) => { llamadas.push({ pathname, tipo: a.type, id }); return { url: `https://tienda.public.blob.vercel-storage.com/${pathname}` }; });
  let recibido = "";
  render(<SubirArchivo etiqueta="Archivo" tipos="plano" alSubir={async (id) => { recibido = id; }} />);
  elegir(pdf());
  await screen.findByText("Archivo subido");
  expect(llamadas).toHaveLength(1);
  expect(llamadas[0]).toMatchObject({ tipo: "application/pdf", id: recibido });
  const [fila] = await deps.db.select().from(archivo).where(eq(archivo.id, recibido));
  expect(fila!.url).toBe(`https://tienda.public.blob.vercel-storage.com/${llamadas[0]!.pathname}`);
});

test("si falla la subida a Blob se muestra un error claro y no se confirma nada", async () => {
  const { deps } = await entornoWeb("diseno", {}, conBlob);
  usarSubidaABlob(async () => { throw new Error("network"); });
  render(<SubirArchivo etiqueta="Archivo" tipos="plano" alSubir={async () => {}} />);
  elegir(pdf());
  await screen.findByText(/No se pudo subir el archivo/);
  expect((await deps.db.select().from(archivo))[0]!.url).toBeNull();
});

test("ofrece «Tomar foto» con la cámara y sube lo que se toma", async () => {
  await entornoWeb("diseno");
  const recibidos: string[] = [];
  render(<SubirArchivo etiqueta="Archivo" tipos="plano" alSubir={async (id) => { recibidos.push(id); }} />);
  const camara = screen.getByLabelText("Tomar foto de Archivo") as HTMLInputElement;
  expect(camara.getAttribute("capture")).toBe("environment");
  expect(camara.accept).toBe("image/*");
  fireEvent.change(camara, { target: { files: [foto()] } });
  await screen.findByText("Archivo subido");
  expect(recibidos.length).toBe(1);
});
