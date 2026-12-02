// Uso: bun run claves            → genera una clave nueva para TODOS los usuarios y la muestra UNA vez
//      bun run claves correo...  → solo para esos correos
// Cierra las sesiones abiertas de esos usuarios. Variables: TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, BETTER_AUTH_SECRET, BETTER_AUTH_URL
import { restablecerClave } from "../src/api/auth";
import { generarClave } from "../src/api/claves";
import { crearDb } from "../src/db/cliente";
import { usuario } from "../src/db/schema";

const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: token, BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: baseURL } = process.env;
if (!url || !secret || secret.length < 32 || !baseURL) {
  console.error("Faltan variables en el archivo .env: TURSO_DATABASE_URL, BETTER_AUTH_SECRET (32+ caracteres) y BETTER_AUTH_URL.");
  process.exit(1);
}
const db = crearDb(url, token);
const pedidos = process.argv.slice(2);
const todos = await db.select({ correo: usuario.correo, nombre: usuario.nombre, rol: usuario.rol }).from(usuario);
const elegidos = pedidos.length > 0 ? todos.filter((u) => pedidos.includes(u.correo)) : todos;
if (elegidos.length === 0) { console.error("No encontré usuarios para cambiar."); process.exit(1); }

const filas: string[] = [];
for (const u of elegidos) {
  const clave = generarClave();
  await restablecerClave(db, u.correo, clave, { secret, baseURL });
  filas.push(`  ${u.nombre.padEnd(14)} ${u.correo.padEnd(34)} ${clave}`);
}
console.log("\nClaves nuevas. GUARDA ESTA LISTA: no se vuelven a mostrar. Las claves anteriores ya no sirven.\n");
console.log(`  ${"Usuario".padEnd(14)} ${"Correo".padEnd(34)} Clave`);
console.log(filas.join("\n") + "\n");
