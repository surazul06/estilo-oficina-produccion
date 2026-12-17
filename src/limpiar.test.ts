import { expect, test } from "bun:test";
import { getTableName, is } from "drizzle-orm";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import * as esquema from "./db/schema";
import { crearDbMemoria } from "./db/cliente";
import { A_BORRAR, A_CONSERVAR, borrarTodo, contar, copiaDeLoQueSeBorra } from "./limpiar";
import { archivo, itemProyecto, material, modelo, pedido, lineaPedido, proyecto, stock, usuario, versionModelo, checklistNorma, puntoChecklist } from "./db/schema";

test("toda tabla del esquema está en la lista de lo que se borra o de lo que se conserva (si se agrega una tabla, hay que decidir)", () => {
  const todas = (Object.values(esquema).filter((x) => is(x, SQLiteTable)) as unknown as SQLiteTable[]).map(getTableName).sort();
  const decididas = [...A_BORRAR, ...A_CONSERVAR].map(getTableName).sort();
  expect(decididas).toEqual(todas);
});

test("borra los datos de trabajo y conserva usuarios y checklists", async () => {
  const db = await crearDbMemoria();
  const [u] = await db.insert(usuario).values({ id: "u1", nombre: "Paul", correo: "p@x.pe", rol: "admin" }).returning();
  const [a] = await db.insert(archivo).values({ tipo: "image/jpeg", clave: "a.jpg", nombreOriginal: "a.jpg", tamanoBytes: 1, subidoPor: u!.id }).returning();
  const [m] = await db.insert(material).values({ nombre: "Melamina", tipo: "tablero", unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5, imagenArchivoId: a!.id }).returning();
  await db.insert(stock).values({ materialId: m!.id, color: null, cantidad: 3 });
  const [mo] = await db.insert(modelo).values({ codigo: "S-B1", nombre: "Silla", categoria: "silla" }).returning();
  await db.insert(versionModelo).values({ modeloId: mo!.id, numero: 1, estado: "validada" });
  const [p] = await db.insert(proyecto).values({ nombre: "CETPRO", cliente: "A8", normaAplicable: "minedu_ebr" }).returning();
  await db.insert(itemProyecto).values({ proyectoId: p!.id, descripcion: "Silla", cantidad: 2 });
  const [ped] = await db.insert(pedido).values({ solicitadoPor: u!.id, rolSolicitante: "almacen" }).returning();
  await db.insert(lineaPedido).values({ pedidoId: ped!.id, materialId: m!.id, cantidad: 5 });
  const [cl] = await db.insert(checklistNorma).values({ norma: "minedu_ebr", version: 1, vigente: true }).returning();
  await db.insert(puntoChecklist).values({ checklistId: cl!.id, clave: "k", texto: "Punto", orden: 1 });

  const copia = await copiaDeLoQueSeBorra(db);
  expect(copia.material).toHaveLength(1);
  await borrarTodo(db);
  expect((await contar(db, A_BORRAR)).every((f) => f.filas === 0)).toBe(true);
  expect(Object.fromEntries((await contar(db, A_CONSERVAR)).map((f) => [f.tabla, f.filas]))).toMatchObject({ usuario: 1, checklist_norma: 1, punto_checklist: 1 });
});
