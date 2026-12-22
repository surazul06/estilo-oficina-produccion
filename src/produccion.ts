import { crearApp } from "./api/app";
import { almacenBlob, almacenSinConfigurar } from "./api/archivos";
import { buscadorDeEntorno } from "./api/fotos-web";
import { crearAuth, resolverUsuarioDeAuth } from "./api/auth";
import type { Db } from "./db/cliente";
import { crearDbRemota } from "./db/cliente-remoto";

type Entorno = Record<string, string | undefined>;

const conHttps = (host: string) => (/^https?:\/\//.test(host) ? host : `https://${host}`);

/**
 * Arma la aplicación para producción (Vercel) solo con variables de entorno.
 * Si falta algo imprescindible lanza un error que dice qué variable falta: así el fallo se entiende desde el navegador.
 */
export function crearAppProduccion(env: Entorno, opciones: { db?: Db } = {}) {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Falta BETTER_AUTH_SECRET (una clave larga y secreta, de 32 caracteres o más)");

  const baseURL = env.BETTER_AUTH_URL ? conHttps(env.BETTER_AUTH_URL)
    : env.VERCEL_PROJECT_PRODUCTION_URL ? conHttps(env.VERCEL_PROJECT_PRODUCTION_URL)
    : env.VERCEL_URL ? conHttps(env.VERCEL_URL) : null;
  if (!baseURL) throw new Error("Falta BETTER_AUTH_URL (la dirección pública de la aplicación, por ejemplo https://estilo-oficina.vercel.app)");

  let db = opciones.db;
  if (!db) {
    if (!env.TURSO_DATABASE_URL) throw new Error("Falta TURSO_DATABASE_URL (la dirección de tu base de datos en Turso)");
    db = crearDbRemota(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN); // primero valida que la dirección sea de Turso
    if (!env.TURSO_AUTH_TOKEN) throw new Error("Falta TURSO_AUTH_TOKEN (la clave de acceso a tu base de datos en Turso)");
  }

  // Direcciones desde las que el navegador puede entrar (también las de vista previa que crea Vercel).
  const origenes = [...new Set([
    baseURL, env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL,
    ...(env.ORIGENES_EXTRA ?? "").split(",").map((s) => s.trim()),
  ].filter((x): x is string => !!x).map((h) => new URL(conHttps(h)).origin))];

  const auth = crearAuth(db, { secret, baseURL, origenesConfiables: origenes });
  return crearApp({
    db,
    almacen: env.BLOB_PRIVATE_READ_WRITE_TOKEN
      ? almacenBlob(db, { token: env.BLOB_PRIVATE_READ_WRITE_TOKEN, privado: true })
      : env.BLOB_READ_WRITE_TOKEN ? almacenBlob(db, { token: env.BLOB_READ_WRITE_TOKEN }) : almacenSinConfigurar(),
    fotos: buscadorDeEntorno(env),
    autenticacion: auth,
    resolverUsuario: resolverUsuarioDeAuth(auth),
    config: {
      liberacionActiva: env.LIBERACION_ACTIVA === "true",
      diasStockVigente: Number(env.STOCK_VIGENTE_DIAS ?? 30),
      accesoAbierto: env.ACCESO_ABIERTO !== "false",
    },
  });
}
