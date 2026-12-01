// Uso: bun run demo   →   rehace demo.db (un usuario por rol y la OP Z0100-164 cargada) y deja TODO andando
// en una sola terminal: la API y la pantalla, en puertos libres. Se apaga con Ctrl + C.
// Solo para probar el diseño y el flujo en tu computadora: se niega a escribir en una base remota.
import { rmSync } from "node:fs";
import { crearApp } from "../src/api/app";
import { crearAuth, crearUsuarioInvitado, resolverUsuarioDeAuth } from "../src/api/auth";
import { almacenFalso, almacenLocal } from "../src/api/archivos";
import { SECRETO_DESARROLLO } from "../src/api/secreto-dev";
import { crearDb, migrarDb } from "../src/db/cliente";
import { usuario } from "../src/db/schema";
import { ROLES, type Rol } from "../src/domain/tipos";
import { cargarPilotoOp164 } from "../src/semillas/piloto-op164";

const url = process.env.TURSO_DATABASE_URL ?? "file:demo.db";
if (!url.startsWith("file:")) { console.error("La demo solo escribe en un archivo local (file:…), nunca en una base remota."); process.exit(1); }
if (url === "file:local.db") { console.error("No uses local.db para la demo: se borraría. Usa el valor por defecto (file:demo.db)."); process.exit(1); }
rmSync(url.slice(5), { force: true });

const CLAVE = "demo1234";
const NOMBRES: Record<Rol, string> = { ventas: "Ventas", diseno: "Diseño", coordinacion: "Coordinación", planta: "Planta", almacen: "Almacén", gerencia: "Gerencia" };

const db = crearDb(url, undefined);
await migrarDb(db);
for (const rol of ROLES) {
  await crearUsuarioInvitado(db, { nombre: `Demo ${NOMBRES[rol]}`, correo: `${rol}@demo.pe`, clave: CLAVE, rol }, { secret: SECRETO_DESARROLLO, baseURL: "http://localhost:3000" });
}

// Para preparar los datos se actúa como los usuarios reales de cada rol (las claves foráneas lo exigen).
const idsPorRol = new Map((await db.select().from(usuario)).map((u) => [u.rol, u.id]));
const app = crearApp({
  db, almacen: almacenFalso(), config: { liberacionActiva: false, diasStockVigente: 30 },
  resolverUsuario: async (c) => { const rol = c.req.header("x-rol") as Rol | undefined; return rol && idsPorRol.has(rol) ? { id: idsPorRol.get(rol)!, rol } : null; },
});
/** Llama a la API como un rol; si algo falla, la demo se detiene con el motivo en vez de quedar a medias. */
async function como(rol: Rol, ruta: string, metodo = "GET", cuerpo?: unknown): Promise<Response> {
  const r = await app.request(ruta, { method: metodo, headers: { "content-type": "application/json", "x-rol": rol }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  if (!r.ok) throw new Error(`La demo no pudo preparar los datos: ${metodo} ${ruta} respondió ${r.status} ${await r.clone().text()}`);
  return r;
}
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

// Puertos libres: se pide uno al sistema y se suelta, para no chocar con otras apps (3000, 5173…).
const libre = () => { const p = Bun.serve({ port: 0, fetch: () => new Response() }); const n = p.port!; p.stop(true); return n; };
const puertoApi = libre();
const puertoWeb = libre();
const origenWeb = `http://localhost:${puertoWeb}`;

const auth = crearAuth(db, { secret: SECRETO_DESARROLLO, baseURL: `http://localhost:${puertoApi}`, origenesConfiables: [origenWeb] });
const appReal = crearApp({
  db, almacen: almacenLocal("datos/archivos"), autenticacion: auth, resolverUsuario: resolverUsuarioDeAuth(auth),
  config: { liberacionActiva: false, diasStockVigente: 30 },
});
const api = Bun.serve({ port: puertoApi, fetch: appReal.fetch });

const { createServer } = await import("vite");
const vite = await createServer({
  configFile: "vite.config.ts", logLevel: "error",
  server: { port: puertoWeb, strictPort: true, proxy: { "/api": `http://localhost:${puertoApi}` } },
});
await vite.listen();

console.log("\n=====================================================");
console.log(`  Demo lista: abre  ${origenWeb}`);
console.log("=====================================================");
console.log(`\nEntra con cualquiera de estos usuarios (clave: ${CLAVE}):\n`);
for (const rol of ROLES) console.log(`  ${NOMBRES[rol].padEnd(13)} ${rol}@demo.pe`);
console.log("\nPara apagar todo: Ctrl + C en esta terminal.\n");

const apagar = async () => { api.stop(true); await vite.close(); process.exit(0); };
process.on("SIGINT", apagar);
process.on("SIGTERM", apagar);
