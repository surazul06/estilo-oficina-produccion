// Uso: bun scripts/crear-usuario.ts "Nombre" correo clave rol
// Variables: TURSO_DATABASE_URL (por defecto file:local.db), TURSO_AUTH_TOKEN, BETTER_AUTH_SECRET, BETTER_AUTH_URL
import { crearDb, migrarDb } from "../src/db/cliente";
import { crearUsuarioInvitado } from "../src/api/auth";
import { ROLES, type Rol } from "../src/domain/tipos";

const [nombre, correo, clave, rol] = process.argv.slice(2);
if (!nombre || !correo || !clave || !rol || !(ROLES as readonly string[]).includes(rol)) {
  console.error(`Uso: bun scripts/crear-usuario.ts "Nombre" correo clave rol\nRoles: ${ROLES.join(", ")}`);
  process.exit(1);
}
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32) {
  console.error("Falta BETTER_AUTH_SECRET (mínimo 32 caracteres).");
  process.exit(1);
}
const db = crearDb(process.env.TURSO_DATABASE_URL ?? "file:local.db", process.env.TURSO_AUTH_TOKEN);
await migrarDb(db);
await crearUsuarioInvitado(db, { nombre, correo, clave, rol: rol as Rol }, { secret, baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000" });
console.log(`Usuario ${correo} creado con el rol ${rol}.`);
