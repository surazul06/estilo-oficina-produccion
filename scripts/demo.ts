// Uso: bun run demo   →   crea demo.db (se borra y se rehace) con un usuario por rol y la OP Z0100-164 cargada.
// Después: bun run dev:demo   y en otra terminal   bun run web:demo   → http://localhost:5173
// Solo para probar el diseño y el flujo en tu computadora: se niega a escribir en una base remota.
import { rmSync } from "node:fs";
import { crearApp } from "../src/api/app";
import { crearUsuarioInvitado } from "../src/api/auth";
import { almacenFalso } from "../src/api/archivos";
import { SECRETO_DESARROLLO } from "../src/api/secreto-dev";
import { crearDb, migrarDb } from "../src/db/cliente";
import { ROLES, type Rol } from "../src/domain/tipos";
import { cargarPilotoOp164 } from "../src/semillas/piloto-op164";

const url = process.env.TURSO_DATABASE_URL ?? "file:demo.db";
if (!url.startsWith("file:")) { console.error("La demo solo escribe en un archivo local (file:…), nunca en una base remota."); process.exit(1); }
if (url === "file:local.db") { console.error("No uses local.db para la demo: se borraría. Usa el valor por defecto (file:demo.db)."); process.exit(1); }
rmSync(url.slice(5), { force: true });

const CLAVE = "demo-12345";
const NOMBRES: Record<Rol, string> = { ventas: "Ventas", diseno: "Diseño", coordinacion: "Coordinación", planta: "Planta", almacen: "Almacén", gerencia: "Gerencia" };

const db = crearDb(url, undefined);
await migrarDb(db);
for (const rol of ROLES) {
  await crearUsuarioInvitado(db, { nombre: `Demo ${NOMBRES[rol]}`, correo: `${rol}@demo.pe`, clave: CLAVE, rol }, { secret: SECRETO_DESARROLLO, baseURL: "http://localhost:3000" });
}

const app = crearApp({
  db, almacen: almacenFalso(), config: { liberacionActiva: false, diasStockVigente: 30 },
  resolverUsuario: async (c) => { const rol = c.req.header("x-rol") as Rol | undefined; return rol ? { id: "demo", rol } : null; },
});
const como = (rol: Rol, ruta: string, metodo = "GET", cuerpo?: unknown) =>
  app.request(ruta, { method: metodo, headers: { "content-type": "application/json", "x-rol": rol }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
const leer = async <T>(r: Response | Promise<Response>) => (await r).json() as Promise<T>;

const { proyectoId } = await cargarPilotoOp164(app);

// Un ítem ya recorrido por el flujo, para ver las pantallas con datos: validado, aprobado, con avance, stock y entrega.
const modelos = await leer<{ id: string; codigo: string; versiones: { id: string }[] }[]>(como("diseno", "/api/modelos"));
const versionId = modelos.find((m) => m.codigo === "MES-CPU-650")!.versiones[0]!.id;
await como("diseno", `/api/versiones/${versionId}/validar`, "POST", {});
const proyecto = await leer<{ items: { id: string; versionModeloId: string }[] }>(como("diseno", `/api/proyectos/${proyectoId}`));
const item = proyecto.items.find((i) => i.versionModeloId === versionId)!;
await como("diseno", `/api/items/${item.id}/transicion`, "POST", { hacia: "aprobado_tecnico", puntosMarcados: [] });
await como("planta", `/api/items/${item.id}/avance/melamina`, "PUT", { estado: "terminado", horasEstimadas: 16 });
await como("planta", `/api/items/${item.id}/avance/metal`, "PUT", { estado: "en_proceso" });
const materiales = await leer<{ id: string; nombre: string }[]>(como("almacen", "/api/materiales"));
const melamina = materiales.find((m) => /melamina/i.test(m.nombre));
if (melamina) await como("almacen", `/api/materiales/${melamina.id}/stock`, "PUT", { color: "Haya", cantidad: 3 });
await como("coordinacion", `/api/proyectos/${proyectoId}`, "PATCH", { fechaDespacho: new Date(Date.now() + 14 * 86_400_000).toISOString() });

console.log("\nDemo lista en demo.db. Entra con cualquiera de estos usuarios (clave: " + CLAVE + "):\n");
for (const rol of ROLES) console.log(`  ${NOMBRES[rol].padEnd(13)} ${rol}@demo.pe`);
console.log("\nSiguiente: bun run dev:demo   (y en otra terminal)   bun run web:demo   → http://localhost:5173\n");
