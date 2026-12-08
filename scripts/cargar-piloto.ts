// Uso: bun scripts/cargar-piloto.ts [--solo-biblioteca]   (carga los 6 ítems de la OP Z0100-164 en la base local o en Turso;
//   con --solo-biblioteca carga solo materiales y modelos que falten, para importar la OP después desde su PDF)
// Variables: TURSO_DATABASE_URL (por defecto file:local.db), TURSO_AUTH_TOKEN
import { crearApp } from "../src/api/app";
import { almacenFalso } from "../src/api/archivos";
import { crearDb, migrarDb } from "../src/db/cliente";
import type { Rol } from "../src/domain/tipos";
import { cargarBibliotecaPiloto, cargarPilotoOp164 } from "../src/semillas/piloto-op164";

// Se dice siempre en qué base se escribe: sin la variable, la carga iría a un archivo local y no a producción.
const destino = process.env.TURSO_DATABASE_URL ?? "file:local.db";
if (!process.env.TURSO_DATABASE_URL) console.warn("Aviso: no hay TURSO_DATABASE_URL; se usa la base local file:local.db (no es la de producción).");
console.log(`Base de datos: ${destino}`);
const db = crearDb(destino, process.env.TURSO_AUTH_TOKEN);
await migrarDb(db);
// App solo para esta carga, sin servidor: el rol sale del encabezado de cada petición interna.
const app = crearApp({
  db,
  almacen: almacenFalso(),
  config: { liberacionActiva: false, diasStockVigente: 30 },
  resolverUsuario: async (c) => {
    const rol = c.req.header("x-rol") as Rol | undefined;
    return rol ? { id: "carga-inicial", rol } : null;
  },
});
if (process.argv.includes("--solo-biblioteca")) {
  // Se puede repetir: agrega solo lo que falte (los 6 modelos base y los 7 de las familias) y no toca lo ya cargado.
  const { base, familias } = await cargarBibliotecaPiloto(app);
  console.log(`Biblioteca al día: ${base} modelos base y ${familias} modelos de familias nuevos en borrador (sin proyecto: se importa desde el PDF de la OP).`);
} else {
  const { proyectoId, modelos } = await cargarPilotoOp164(app);
  console.log(`Cargado el proyecto ${proyectoId} y ${Object.keys(modelos).length} modelos en borrador.`);
}
