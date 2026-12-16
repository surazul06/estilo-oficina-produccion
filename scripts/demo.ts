// Uso: bun run demo   →   rehace demo.db (un usuario por rol y la OP Z0100-164 cargada) y deja TODO andando
// en una sola terminal: la API y la pantalla, en puertos libres. Se apaga con Ctrl + C.
// Solo para probar el diseño y el flujo en tu computadora: se niega a escribir en una base remota.
import { rmSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join, resolve } from "node:path";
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
const NOMBRES: Record<Rol, string> = { ventas: "Ventas", diseno: "Diseño", coordinacion: "Coordinación", planta: "Planta", almacen: "Almacén", compras: "Compras", contabilidad: "Contabilidad", gerencia: "Gerencia", admin: "Administrador" };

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
const proyecto = await leer<{ items: { id: string; cantidad: number; versionModeloId: string }[] }>(como("diseno", `/api/proyectos/${proyectoId}`));
const item = proyecto.items.find((i) => i.versionModeloId === versionId)!;
await como("diseno", `/api/items/${item.id}/transicion`, "POST", { hacia: "aprobado_tecnico", puntosMarcados: [] });
await como("planta", `/api/items/${item.id}/avance/melamina`, "PUT", { terminadas: item.cantidad, horasEstimadas: 16 });
// Metal a medio camino por estaciones: todo cortado, parte soldado y un poco pintado.
for (const [estacion, n] of [["corte", item.cantidad], ["soldadura", Math.floor(item.cantidad * 0.6)], ["pintura", Math.floor(item.cantidad * 0.2)]] as const) {
  await como("planta", `/api/items/${item.id}/avance/metal/${estacion}`, "PUT", { terminadas: n });
}
await como("almacen", `/api/items/${item.id}/despachos`, "POST", { cantidad: 5, documento: "T001-000001", nota: "Primer envío" });
const materiales = await leer<{ id: string; nombre: string }[]>(como("almacen", "/api/materiales"));
const melamina = materiales.find((m) => /melamina/i.test(m.nombre));
if (melamina) await como("almacen", `/api/materiales/${melamina.id}/stock`, "PUT", { color: "Haya", cantidad: 3 });
await como("coordinacion", `/api/proyectos/${proyectoId}`, "PATCH", { fechaDespacho: new Date(Date.now() + 14 * 86_400_000).toISOString() });

// Un solo puerto sirve la API y la pantalla ya compilada: un enlace simple, sin servidor de desarrollo aparte.
const preferido = 4000;
const libre = (n: number) => { try { const p = Bun.serve({ port: n, fetch: () => new Response() }); p.stop(true); return true; } catch { return false; } };
const puerto = libre(preferido) ? preferido : (() => { const p = Bun.serve({ port: 0, fetch: () => new Response() }); const n = p.port!; p.stop(true); return n; })();

// Direcciones con las que otros dispositivos de la misma Wi-Fi pueden abrir la demo.
const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i!.address);
const origenes = [`http://localhost:${puerto}`, `http://127.0.0.1:${puerto}`, ...ips.map((ip) => `http://${ip}:${puerto}`)];

const auth = crearAuth(db, { secret: SECRETO_DESARROLLO, baseURL: `http://localhost:${puerto}`, origenesConfiables: origenes });
const appReal = crearApp({
  db, almacen: almacenLocal("datos/archivos"), autenticacion: auth, resolverUsuario: resolverUsuarioDeAuth(auth),
  config: { liberacionActiva: false, diasStockVigente: 30, accesoAbierto: true },
});

const { build } = await import("vite");
await build({ configFile: "vite.config.ts", logLevel: "error" });
const dist = resolve("dist");

const servidor = Bun.serve({
  port: puerto, hostname: "0.0.0.0",
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith("/api/")) return appReal.fetch(req);
    // Archivos de la pantalla; cualquier otra ruta devuelve index.html (la pantalla maneja sus rutas).
    const archivo = resolve(join(dist, pathname));
    if (archivo.startsWith(dist) && pathname !== "/" && (await Bun.file(archivo).exists())) return new Response(Bun.file(archivo));
    return new Response(Bun.file(join(dist, "index.html")), { headers: { "content-type": "text/html; charset=utf-8" } });
  },
});

console.log("\n=====================================================");
console.log(`  Demo lista. En esta computadora abre:  http://localhost:${puerto}`);
for (const ip of ips) console.log(`  Celulares y otras PC (misma Wi-Fi):    http://${ip}:${puerto}`);
console.log("=====================================================");
console.log("\nAl abrir el enlace se ve todo en modo «Solo lectura». Para editar, toca «Entrar para editar»");
console.log(`con cualquiera de estos usuarios (clave: ${CLAVE}):\n`);
for (const rol of ROLES) console.log(`  ${NOMBRES[rol].padEnd(13)} ${rol}@demo.pe`);
console.log("\nPara apagar todo: Ctrl + C en esta terminal.\n");

const apagar = async () => { servidor.stop(true); process.exit(0); };
process.on("SIGINT", apagar);
process.on("SIGTERM", apagar);
