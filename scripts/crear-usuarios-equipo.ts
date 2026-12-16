// Uso: bun run usuarios   →   crea un usuario por rol con una clave inicial al azar y la muestra UNA vez.
// Variables: TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, BETTER_AUTH_SECRET, BETTER_AUTH_URL, CORREO_DOMINIO (opcional)
import { crearUsuarioInvitado } from "../src/api/auth";
import { generarClave } from "../src/api/claves";
import { crearDb } from "../src/db/cliente";
import { ROLES } from "../src/domain/tipos";

const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: token, BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: baseURL } = process.env;
if (!url || !secret || secret.length < 32 || !baseURL) {
  console.error("Faltan variables en el archivo .env: TURSO_DATABASE_URL, BETTER_AUTH_SECRET (32+ caracteres) y BETTER_AUTH_URL.");
  process.exit(1);
}
const dominio = process.env.CORREO_DOMINIO ?? "estilooficina.pe";
const NOMBRES: Record<string, string> = { ventas: "Ventas", diseno: "Diseño", coordinacion: "Coordinación", planta: "Planta", almacen: "Almacén", compras: "Compras", contabilidad: "Contabilidad", gerencia: "Gerencia", admin: "Administrador" };

const db = crearDb(url, token);
const filas: string[] = [];
for (const rol of ROLES) {
  const correo = `${rol}@${dominio}`;
  const clave = generarClave();
  try {
    await crearUsuarioInvitado(db, { nombre: NOMBRES[rol]!, correo, clave, rol }, { secret, baseURL });
    filas.push(`  ${NOMBRES[rol]!.padEnd(13)} ${correo.padEnd(34)} ${clave}`);
  } catch (e) {
    filas.push(`  ${NOMBRES[rol]!.padEnd(13)} ${correo.padEnd(34)} (no se creó: ${e instanceof Error ? e.message : e})`);
  }
}
console.log("\nUsuarios del equipo. GUARDA ESTA LISTA: las claves no se vuelven a mostrar.\n");
console.log(`  ${"Rol".padEnd(13)} ${"Correo".padEnd(34)} Clave`);
console.log(filas.join("\n"));
console.log("\nCada persona entra con «Entrar para editar» en la plataforma.\n");
