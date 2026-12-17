// Uso: bun run limpiar              →   solo cuenta lo que se borraría (no cambia nada).
//      bun run limpiar --aplicar    →   guarda una copia en un archivo y, si escribes la frase de confirmación, borra.
// Se borra todo menos los usuarios (y sus sesiones) y los checklists de la norma. No se puede deshacer: queda la copia.
// Variables: TURSO_DATABASE_URL, TURSO_AUTH_TOKEN (en el archivo .env)
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { crearDb } from "../src/db/cliente";
import { A_BORRAR, A_CONSERVAR, FRASE_CONFIRMACION, borrarTodo, contar, copiaDeLoQueSeBorra } from "../src/limpiar";

const url = process.env.TURSO_DATABASE_URL;
if (!url) { console.error("Falta TURSO_DATABASE_URL en el archivo .env"); process.exit(1); }
const db = crearDb(url, process.env.TURSO_AUTH_TOKEN);
const destino = url.startsWith("file:") ? "base local (file:…)" : url.replace(/^libsql:\/\//, "").split(".")[0];

const aBorrar = await contar(db, A_BORRAR);
const aConservar = await contar(db, A_CONSERVAR);
console.log(`\nBase de datos: ${destino}\n`);
console.log("SE BORRARÍA:");
for (const f of aBorrar) console.log(`  ${f.tabla.padEnd(22)} ${f.filas}`);
console.log("\nSE CONSERVA:");
for (const f of aConservar) console.log(`  ${f.tabla.padEnd(22)} ${f.filas}`);

if (!process.argv.includes("--aplicar")) {
  console.log("\nNo se cambió nada. Para borrar de verdad: bun run limpiar --aplicar");
  process.exit(0);
}

const carpeta = join(homedir(), "Respaldos-EstiloOficina");
await mkdir(carpeta, { recursive: true });
const archivo = join(carpeta, `antes-de-limpiar_${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
await writeFile(archivo, JSON.stringify(await copiaDeLoQueSeBorra(db), null, 2));
console.log(`\nCopia guardada en: ${archivo}`);

const respuesta = prompt(`\nEsto NO se puede deshacer. Para continuar escribe exactamente «${FRASE_CONFIRMACION}»: `);
if (respuesta?.trim() !== FRASE_CONFIRMACION) { console.log("No se borró nada."); process.exit(0); }
await borrarTodo(db);
console.log("Listo: la plataforma quedó vacía (usuarios y checklists se conservaron).");
