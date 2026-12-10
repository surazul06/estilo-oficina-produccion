import { test, expect } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { archivo, avanceEstacion, itemProyecto, material, proyecto } from "../../db/schema";
import { conChecklist, proyectoConItems } from "../fixturas";
import { entornoWeb, montar, screen, usarDom } from "../prueba";
import type { Rol } from "../../domain/tipos";

usarDom();

async function ficha(rol: Rol, cual: "aprobado" | "porRevisar" = "porRevisar", opciones: Parameters<typeof proyectoConItems>[1] = {}) {
  const { deps } = await entornoWeb(rol);
  const f = await proyectoConItems(deps, opciones);
  const itemId = f[cual];
  montar(`/proyectos/${f.proyectoId}/items/${itemId}`);
  return { deps, ...f, itemId };
}

test("la ficha muestra la descripción, cantidad, estado, modelo y colores del ítem", async () => {
  await ficha("diseno");
  await screen.findByRole("heading", { name: "Mesa CPU aula 2" });
  expect(screen.getByText("Por revisar")).toBeTruthy();
  const datos = within(screen.getByRole("region", { name: "Datos del ítem" }));
  await waitFor(() => expect(datos.getByText("Modelo").nextElementSibling!.textContent).toBe("Mesa CPU 650 (v1)"));
  expect(datos.getByText("Melamina").nextElementSibling!.textContent).toBe("Haya");
  expect(datos.getByText("Cantidad").nextElementSibling!.textContent).toBe("5");
});

test("el despiece muestra las piezas por unidad y del lote completo", async () => {
  await ficha("planta", "aprobado");
  const fila = (await screen.findByText("Parante")).closest("tr")!;
  expect(within(fila).getByText("4")).toBeTruthy();   // por unidad
  expect(within(fila).getByText("40")).toBeTruthy();  // 4 × 10 del lote
  const base = screen.getByText("Tablero superior").closest("tr")!;
  expect(within(base).getByText("10")).toBeTruthy();
});

test("el visor muestra el plano adjunto al ítem (imagen)", async () => {
  const { deps, itemId } = await ficha("diseno");
  const [a] = await deps.db.insert(archivo).values({ tipo: "image/png", clave: "plano.png", nombreOriginal: "plano.png", tamanoBytes: 5 }).returning();
  await deps.db.update(itemProyecto).set({ archivoFuenteId: a!.id }).where(eq(itemProyecto.id, itemId));
  // se vuelve a montar para que cargue el archivo recién agregado
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  const it = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, itemId));
  montar(`/proyectos/${it[0]!.proyectoId}/items/${itemId}`);
  const img = await screen.findByAltText("Plano plano.png");
  expect((img as HTMLImageElement).src).toBe("https://almacen.falso/plano.png");
});

test("sin plano adjunto el visor lo dice", async () => {
  await ficha("diseno");
  await screen.findByText("Este ítem no tiene plano adjunto");
});

test("Diseño no puede aprobar hasta marcar todos los puntos del checklist", async () => {
  const { deps } = await entornoWeb("diseno");
  const f = await proyectoConItems(deps);
  await conChecklist(deps);
  montar(`/proyectos/${f.proyectoId}/items/${f.porRevisar}`);
  const aprobar = (await screen.findByRole("button", { name: "Aprobar" })) as HTMLButtonElement;
  expect(aprobar.disabled).toBe(true);
  await screen.findByLabelText("Las medidas coinciden con la norma");
  expect(aprobar.disabled).toBe(true);
  fireEvent.click(screen.getByLabelText("Las medidas coinciden con la norma"));
  expect(aprobar.disabled).toBe(true);
  fireEvent.click(screen.getByLabelText("Los cantos están protegidos"));
  expect(aprobar.disabled).toBe(false);
  fireEvent.click(aprobar);
  await screen.findByText("Por revisar → Aprobado técnico");
});

test("sin checklist cargado se avisa y se puede aprobar igual", async () => {
  await ficha("diseno");
  await screen.findByText(/No hay checklist cargado para esta norma/);
  const aprobar = (await screen.findByRole("button", { name: "Aprobar" })) as HTMLButtonElement;
  await waitFor(() => expect(aprobar.disabled).toBe(false));
});

test("Observar exige escribir las observaciones y queda en el historial", async () => {
  await ficha("diseno");
  fireEvent.click(await screen.findByRole("button", { name: "Observar" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
  await screen.findByText("Escribe las observaciones del ítem");
  fireEvent.change(screen.getByLabelText("Observaciones o motivo"), { target: { value: "El ancho del tablero no cumple" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
  await screen.findByText("Por revisar → Observado");
  expect(screen.getByText(/El ancho del tablero no cumple/)).toBeTruthy();
});

test("Ventas no ve Aprobar ni Observar", async () => {
  await ficha("ventas");
  await screen.findByRole("heading", { name: "Mesa CPU aula 2" });
  expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Observar" })).toBeNull();
});

test("Coordinación libera un ítem aprobado", async () => {
  await ficha("coordinacion", "aprobado");
  fireEvent.click(await screen.findByRole("button", { name: "Liberar a Planta" }));
  await screen.findByText("Aprobado técnico → Liberado");
});

test("Planta no ve botones de revisión ni de liberación", async () => {
  await ficha("planta", "aprobado");
  await screen.findByRole("heading", { name: "Mesa CPU aula 1" });
  expect(screen.queryByRole("button", { name: "Liberar a Planta" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Volver a revisión" })).toBeNull();
});

test("reabrir un ítem aprobado exige un motivo y deja constancia", async () => {
  await ficha("ventas", "aprobado");
  fireEvent.click(await screen.findByRole("button", { name: "Volver a revisión" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
  await screen.findByText("Este cambio exige un motivo escrito");
  fireEvent.change(screen.getByLabelText("Observaciones o motivo"), { target: { value: "El cliente cambió la medida" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
  await screen.findByText("Aprobado técnico → Por revisar");
  expect(screen.getByText(/El cliente cambió la medida/)).toBeTruthy();
});

test("Planta marca toda el área y el ítem avanza 50 %", async () => {
  await ficha("planta", "aprobado");
  fireEvent.click(await screen.findByRole("button", { name: "Marcar toda el área de Melamina" }));
  await screen.findByText("50 %");
  await waitFor(() => expect(screen.getAllByText("10 de 10 terminadas").length).toBe(4)); // las 4 estaciones de melamina
});

test("Planta escribe cuántas unidades lleva en una estación y el avance sigue ese número", async () => {
  await ficha("planta", "aprobado");
  fireEvent.change(await screen.findByLabelText("Unidades terminadas de Melamina · Corte"), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar unidades de Melamina · Corte" }));
  await screen.findByText("5 de 10 terminadas");
  await screen.findByText("6 %"); // corte a la mitad = 12,5 % de la melamina; con metal en 0, el ítem va en 6 %
});

test("Ventas ve el avance pero no puede cambiarlo", async () => {
  await ficha("ventas", "aprobado");
  await screen.findByText("Avance de fabricación");
  expect(screen.queryByRole("button", { name: "Marcar toda el área de Melamina" })).toBeNull();
  expect(screen.getAllByText("Pendiente").length).toBeGreaterThanOrEqual(2);
});

test("Planta carga las horas estimadas de un área", async () => {
  await ficha("planta", "aprobado");
  fireEvent.change(await screen.findByLabelText("Horas estimadas de melamina"), { target: { value: "8" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar horas de melamina" }));
  await screen.findByText("Horas estimadas: 8 h");
  expect(screen.getByText("Horas estimadas: sin estimar")).toBeTruthy(); // metal
});

test("el ítem aprobado lista sus materiales y accesorios con su situación de stock y la foto", async () => {
  const { deps, reg } = await ficha("planta", "aprobado");
  const [a] = await deps.db.insert(archivo).values({ tipo: "image/webp", clave: "regaton.webp", nombreOriginal: "regaton.webp", tamanoBytes: 5 }).returning();
  await deps.db.update(material).set({ imagenArchivoId: a!.id }).where(eq(material.id, reg));
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  const [it] = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.descripcion, "Mesa CPU aula 1"));
  montar(`/proyectos/${it!.proyectoId}/items/${it!.id}`);
  await screen.findByText("Regatón de PVC");
  expect(screen.getAllByText("Sin dato de stock").length).toBe(3);
  await waitFor(() => expect(screen.getByAltText("Imagen de Regatón de PVC")).toBeTruthy());
});

test("un ítem con stock insuficiente muestra cuánto falta", async () => {
  const { deps, reg } = await entornoWeb("planta").then(async ({ deps }) => ({ deps, ...(await proyectoConItems(deps)) }));
  const { stock } = await import("../../db/schema");
  await deps.db.insert(stock).values({ materialId: reg, color: "Negro", cantidad: 12, actualizadoEn: new Date() });
  const [it] = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.descripcion, "Mesa CPU aula 1"));
  montar(`/proyectos/${it!.proyectoId}/items/${it!.id}`);
  await screen.findByText("Faltan 28"); // 40 regatones necesarios − 12
});

test("Ventas corrige los colores de un ítem por revisar", async () => {
  await ficha("ventas");
  const campo = await screen.findByLabelText("Color del metal");
  expect((campo as HTMLInputElement).value).toBe("Negro");
  fireEvent.change(campo, { target: { value: "Blanco" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
  await waitFor(() => expect(within(screen.getByRole("region", { name: "Datos del ítem" })).getByText("Metal").nextElementSibling!.textContent).toBe("Blanco"));
});

test("un ítem aprobado no se edita: no hay formulario de datos", async () => {
  await ficha("ventas", "aprobado");
  await screen.findByRole("heading", { name: "Mesa CPU aula 1" });
  expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull();
});

test("un ítem que no existe muestra el error y un enlace para volver", async () => {
  const { deps } = await entornoWeb("planta");
  const f = await proyectoConItems(deps);
  montar(`/proyectos/${f.proyectoId}/items/no-existe`);
  await screen.findByText(/Ítem no encontrado/);
  expect(screen.getByRole("link", { name: "← Proyecto" })).toBeTruthy();
});

test("si el ítem trae su ficha como imagen, el visor muestra esa imagen y no el PDF completo", async () => {
  const { deps } = await entornoWeb("coordinacion");
  const f = await proyectoConItems(deps);
  const [ficha] = await deps.db.insert(archivo).values({ tipo: "image/jpeg", clave: "ficha-item-1.jpg", nombreOriginal: "ficha-item-1.jpg", tamanoBytes: 10 }).returning();
  const [op] = await deps.db.insert(archivo).values({ tipo: "application/pdf", clave: "op.pdf", nombreOriginal: "OP.pdf", tamanoBytes: 10 }).returning();
  await deps.db.update(itemProyecto).set({ fichaArchivoId: ficha!.id, archivoFuenteId: op!.id }).where(eq(itemProyecto.id, f.aprobado));
  montar(`/proyectos/${f.proyectoId}/items/${f.aprobado}`);
  const imagen = (await screen.findByAltText(/Plano \(ficha técnica del ítem\)/)) as HTMLImageElement;
  expect(imagen.src).toBe("https://almacen.falso/ficha-item-1.jpg");
  expect(screen.queryByTitle(/Plano/)).toBeNull(); // sin marco de PDF
  expect(((await screen.findByRole("link", { name: "Ver la OP completa (PDF)" })) as HTMLAnchorElement).href).toContain("/op.pdf");
});

// Solo se despacha lo terminado: deja el ítem listo en la última estación de cada área.
async function terminado(deps: Awaited<ReturnType<typeof ficha>>["deps"], itemId: string, n = 10) {
  await deps.db.insert(avanceEstacion).values([
    { itemId, area: "melamina", estacion: "armado", terminadas: n }, { itemId, area: "metal", estacion: "armado", terminadas: n }, { itemId, area: "tercero", estacion: "recibido", terminadas: n },
  ]);
}

test("Almacén registra un despacho con su guía y se ve en la lista con lo que falta por despachar", async () => {
  const { deps, itemId } = await ficha("almacen", "aprobado");
  await terminado(deps, itemId);
  await screen.findByRole("heading", { name: "Despachos" });
  expect(screen.getByText("0 de 10 despachadas")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Unidades a despachar"), { target: { value: "4" } });
  fireEvent.change(screen.getByLabelText("Guía de remisión (opcional)"), { target: { value: "T001-000123" } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar despacho" }));
  await screen.findByText("4 de 10 despachadas");
  expect(screen.getByText("T001-000123")).toBeTruthy();
});

test("un despacho mayor a lo que falta no se envía: el campo tiene como máximo lo que queda", async () => {
  const { deps, itemId } = await ficha("almacen", "aprobado");
  await terminado(deps, itemId);
  await screen.findByRole("heading", { name: "Despachos" });
  fireEvent.change(screen.getByLabelText("Unidades a despachar"), { target: { value: "11" } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar despacho" }));
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByText("0 de 10 despachadas")).toBeTruthy(); // el navegador no deja enviar 11 (el motivo del servidor lo cubren las pruebas de la API)
  expect((screen.getByLabelText("Unidades a despachar") as HTMLInputElement).max).toBe("10");
});

test("el campo de despacho no deja pasar de lo que Planta ya terminó", async () => {
  const { deps, itemId } = await ficha("almacen", "aprobado");
  await terminado(deps, itemId, 4);
  await screen.findByRole("heading", { name: "Despachos" });
  await waitFor(() => expect((screen.getByLabelText("Unidades a despachar") as HTMLInputElement).max).toBe("4"));
});

test("una salida equivocada se anula y deja de contar, pero sigue visible como anulada", async () => {
  const { deps, itemId } = await ficha("almacen", "aprobado");
  await terminado(deps, itemId);
  await screen.findByRole("heading", { name: "Despachos" });
  fireEvent.change(screen.getByLabelText("Unidades a despachar"), { target: { value: "6" } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar despacho" }));
  await screen.findByText("6 de 10 despachadas");
  fireEvent.click(screen.getByRole("button", { name: "Anular despacho de 6 unidades" }));
  await screen.findByText("0 de 10 despachadas");
  expect(screen.getByText("Anulado")).toBeTruthy();
});

test("Ventas ve los despachos pero no el formulario para registrarlos", async () => {
  await ficha("ventas", "aprobado");
  await screen.findByRole("heading", { name: "Despachos" });
  expect(screen.getByText("0 de 10 despachadas")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Registrar despacho" })).toBeNull();
});

test("un ítem sin aprobar no muestra la sección de despachos", async () => {
  await ficha("almacen", "porRevisar");
  await screen.findByText("Avance de fabricación").catch(() => undefined);
  expect(screen.queryByRole("heading", { name: "Despachos" })).toBeNull();
});

test("un ítem importado de la OP sin su ficha no vuelca el PDF completo: avisa cómo asignarla", async () => {
  const { deps, itemId } = await ficha("diseno");
  const [op] = await deps.db.insert(archivo).values({ tipo: "application/pdf", clave: "op.pdf", nombreOriginal: "OP.pdf", tamanoBytes: 5 }).returning();
  await deps.db.update(itemProyecto).set({ archivoFuenteId: op!.id }).where(eq(itemProyecto.id, itemId));
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  const it = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, itemId));
  montar(`/proyectos/${it[0]!.proyectoId}/items/${itemId}`);
  await screen.findByText(/Este ítem todavía no tiene su ficha/);
  expect(screen.queryByTitle(/Plano/)).toBeNull(); // sin marco de PDF
  expect(screen.getByRole("link", { name: "Ver la OP completa (PDF)" })).toBeTruthy();
});

test("el aviso de que el modelo es de otro tipo de mueble aparece junto al título del ítem", async () => {
  const { deps, itemId } = await ficha("diseno");
  await deps.db.update(itemProyecto).set({ descripcion: "ANAQUEL METALICO CON DIVISIONES 80X50X1.80" }).where(eq(itemProyecto.id, itemId));
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  const it = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, itemId));
  montar(`/proyectos/${it[0]!.proyectoId}/items/${itemId}`);
  await screen.findByText(/El ítem es un anaquel, pero el modelo asignado es de mesas/);
});

test("Ventas puede subir o tomar la foto/ficha de un ítem y pasa a ser su imagen", async () => {
  const { deps, itemId } = await ficha("ventas");
  const entrada = await screen.findByLabelText("Foto o ficha del ítem");
  fireEvent.change(entrada, { target: { files: [new File([new Uint8Array([255, 216, 255])], "ficha.jpg", { type: "image/jpeg" })] } });
  await screen.findByText("Archivo subido");
  await waitFor(async () => expect((await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, itemId)))[0]!.fichaArchivoId).not.toBeNull());
  expect(screen.getByLabelText("Tomar foto de Foto o ficha del ítem")).toBeTruthy();
});

test("Planta no ve dónde subir la foto del ítem", async () => {
  await ficha("planta");
  await screen.findByRole("heading", { name: "Mesa CPU aula 2" });
  expect(screen.queryByLabelText("Foto o ficha del ítem")).toBeNull();
});

test("el QR de una etiqueta marca la pieza en el despiece", async () => {
  const { deps } = await entornoWeb("planta");
  const f = await proyectoConItems(deps);
  const [it] = await deps.db.select().from(itemProyecto).where(eq(itemProyecto.id, f.aprobado));
  montar(`/proyectos/${f.proyectoId}/items/${f.aprobado}?pieza=Parante&version=${it!.versionCongeladaId}`);
  const fila = (await screen.findByText(/^Parante/)).closest("tr")!;
  expect(within(fila).getByText(/etiqueta/i)).toBeTruthy();
  expect(screen.queryByText(/versión anterior/i)).toBeNull();
});

test("un QR de otra versión del despiece avisa que la etiqueta es vieja", async () => {
  const { deps } = await entornoWeb("planta");
  const f = await proyectoConItems(deps);
  montar(`/proyectos/${f.proyectoId}/items/${f.aprobado}?pieza=Parante&version=version-vieja`);
  expect(await screen.findByText(/versión anterior/i)).toBeTruthy();
});

test("un ítem abierto con el proyecto equivocado en la dirección no mezcla datos: avisa y no muestra la ficha", async () => {
  const { deps } = await entornoWeb("diseno");
  const a = await proyectoConItems(deps);
  const [b] = await deps.db.insert(proyecto).values({ nombre: "Otro colegio", cliente: "X", normaAplicable: "expediente" }).returning();
  montar(`/proyectos/${b!.id}/items/${a.porRevisar}`);
  expect(await screen.findByText(/no pertenece a este proyecto/i)).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Mesa CPU aula 2" })).toBeNull();
});
