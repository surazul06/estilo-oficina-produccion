// Uso: bun scripts/cargar-piloto.ts [--solo-biblioteca]   (carga los 6 ítems de la OP Z0100-164 en la base local o en Turso;
//   con --solo-biblioteca carga solo materiales y modelos, para importar la OP después desde su PDF)
// Variables: TURSO_DATABASE_URL (por defecto file:local.db), TURSO_AUTH_TOKEN
import { crearApp } from "../src/api/app";
import { almacenFalso } from "../src/api/archivos";
import { crearDb, migrarDb } from "../src/db/cliente";
import type { Rol } from "../src/domain/tipos";
import { cargarPilotoOp164 } from "../src/semillas/piloto-op164";

const db = crearDb(process.env.TURSO_DATABASE_URL ?? "file:local.db", process.env.TURSO_AUTH_TOKEN);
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
const soloBiblioteca = process.argv.includes("--solo-biblioteca");
const { proyectoId, modelos } = await cargarPilotoOp164(app, { sinProyecto: soloBiblioteca });
console.log(soloBiblioteca
  ? `Cargados los materiales y ${Object.keys(modelos).length} modelos en borrador (sin proyecto: se importa desde el PDF de la OP).`
  : `Cargado el proyecto ${proyectoId} y ${Object.keys(modelos).length} modelos en borrador.`);
