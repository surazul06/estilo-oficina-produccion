import { expect, test } from "bun:test";
import { crearApp } from "../app";
import { consultasALaVez, depsDePrueba, json } from "../prueba";
import { material, proveedor } from "../../db/schema";

test("las rutas de compras lanzan juntas las consultas que no dependen una de otra", async () => {
  const deps = await depsDePrueba();
  const app = crearApp(deps);
  const [m] = await deps.db.insert(material).values({ nombre: "Tornillo", tipo: "accesorio", unidadCompra: "ciento", unidadConsumo: "unidad", factorConversion: 100 }).returning();
  await deps.db.insert(proveedor).values({ nombre: "Uno", nombreNormalizado: "uno" });
  const r = await app.request("/api/pedidos", json("gerencia", { lineas: [{ materialId: m!.id, cantidad: 3 }] }));
  expect(r.status).toBeLessThan(300);
  const { id } = (await r.json()) as { id: string };
  for (const [ruta, minimo] of [["/api/resumen-compras", 7], ["/api/pedidos", 4], [`/api/pedidos/${id}`, 7], ["/api/materiales-precios", 2], [`/api/materiales/${m!.id}/historial-precios`, 2]] as const) {
    const aLaVez = await consultasALaVez(deps.db, async () => { expect((await app.request(ruta, { headers: { "x-rol": "gerencia" } })).status).toBe(200); });
    expect(`${ruta}: ${aLaVez >= minimo}`).toBe(`${ruta}: true`);
  }
});
