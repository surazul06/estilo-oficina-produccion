// Uso: bun run claves correo...   → genera una clave nueva para esos correos y la muestra UNA vez
//      bun run claves --todos     → para TODOS los usuarios (hay que pedirlo así, a propósito)
// Cierra las sesiones abiertas de esos usuarios. Las claves solo se muestran en pantalla: si la salida se redirige a un archivo
// o a un registro, el script se niega, para que las claves no queden guardadas en texto. Variables: TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, BETTER_AUTH_SECRET, BETTER_AUTH_URL
import { restablecerClave } from "../src/api/auth";
import { generarClave } from "../src/api/claves";
import { crearDb } from "../src/db/cliente";
import { usuario } from "../src/db/schema";

const pedidos = process.argv.slice(2).filter((a) => a !== "--todos");
const todosLosUsuarios = process.argv.includes("--todos");
if (pedidos.length === 0 && !todosLosUsuarios) {
  console.error("Indica a quién cambiarle la clave:\n  bun run claves correo@ejemplo.pe      (uno o varios correos)\n  bun run claves --todos                 (todos los usuarios)");
  process.exit(1);
}
if (!process.stdout.isTTY) {
  console.error("Este script muestra claves nuevas y solo las escribe en la pantalla: no redirijas su salida a un archivo ni a un registro.");
  process.exit(1);
}

const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: token, BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: baseURL } = process.env;
if (!url || !secret || secret.length < 32 || !baseURL) {
  console.error("Faltan variables en el archivo .env: TURSO_DATABASE_URL, BETTER_AUTH_SECRET (32+ caracteres) y BETTER_AUTH_URL.");
  process.exit(1);
}
const db = crearDb(url, token);
const todos = await db.select({ correo: usuario.correo, nombre: usuario.nombre, rol: usuario.rol }).from(usuario);
const elegidos = todosLosUsuarios ? todos : todos.filter((u) => pedidos.includes(u.correo));
const noEncontrados = pedidos.filter((c) => !todos.some((u) => u.correo === c));
if (noEncontrados.length > 0) { console.error(`No encontré estos correos (no cambié ninguna clave): ${noEncontrados.join(", ")}`); process.exit(1); }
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
