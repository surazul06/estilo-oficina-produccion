import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { and, eq } from "drizzle-orm";
import { ErrorDominio } from "../domain/errores";
import type { Db } from "../db/cliente";
import * as schema from "../db/schema";
import { ROLES, type Rol } from "../domain/tipos";
import type { ResolverUsuario } from "./tipos";

export interface OpcionesAuth { secret: string; baseURL: string; permitirRegistro?: boolean; origenesConfiables?: string[] }

/** Better Auth sobre la tabla `usuario`. El registro público está cerrado: solo se invita. */
export function crearAuth(db: Db, o: OpcionesAuth) {
  return betterAuth({
    secret: o.secret,
    baseURL: o.baseURL,
    // En desarrollo el navegador entra por Vite (otro puerto); en producción todo es del mismo origen.
    trustedOrigins: o.origenesConfiables ?? [],
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: { usuario: schema.usuario, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    emailAndPassword: { enabled: true, disableSignUp: !o.permitirRegistro },
    user: {
      modelName: "usuario",
      fields: { name: "nombre", email: "correo", emailVerified: "correoVerificado", createdAt: "creadoEn", updatedAt: "actualizadoEn" },
      // input:false: ningún cliente puede fijar ni cambiar su propio rol; solo la invitación (servidor).
      additionalFields: { rol: { type: "string", required: false, defaultValue: "ventas", input: false } },
    },
  });
}

export type Auth = ReturnType<typeof crearAuth>;

export async function crearUsuarioInvitado(
  db: Db,
  datos: { nombre: string; correo: string; clave: string; rol: Rol },
  opciones: Omit<OpcionesAuth, "permitirRegistro">,
): Promise<void> {
  if (!(ROLES as readonly string[]).includes(datos.rol)) throw new ErrorDominio(`Rol no válido: ${datos.rol}`);
  const [existente] = await db.select({ id: schema.usuario.id }).from(schema.usuario).where(eq(schema.usuario.correo, datos.correo));
  if (existente) throw new ErrorDominio(`Ya existe un usuario con el correo ${datos.correo}`, "conflicto");

  const auth = crearAuth(db, { ...opciones, permitirRegistro: true });
  const { user } = await auth.api.signUpEmail({ body: { name: datos.nombre, email: datos.correo, password: datos.clave } });
  try {
    const [fijado] = await db.update(schema.usuario).set({ rol: datos.rol }).where(eq(schema.usuario.id, user.id)).returning({ id: schema.usuario.id });
    if (!fijado) throw new Error("No se pudo asignar el rol");
  } catch (e) {
    // Sin el rol pedido la cuenta no debe quedar creada (con rol "ventas" por defecto).
    await db.batch([
      db.delete(schema.session).where(eq(schema.session.userId, user.id)),
      db.delete(schema.account).where(eq(schema.account.userId, user.id)),
      db.delete(schema.usuario).where(eq(schema.usuario.id, user.id)),
    ]);
    throw e;
  }
}

/** Cambia la clave de un usuario y cierra sus sesiones abiertas. Es para quien administra (se corre desde un script, no desde la web). */
export async function restablecerClave(db: Db, correo: string, claveNueva: string, opciones: Omit<OpcionesAuth, "permitirRegistro">): Promise<void> {
  const [u] = await db.select({ id: schema.usuario.id }).from(schema.usuario).where(eq(schema.usuario.correo, correo));
  if (!u) throw new ErrorDominio(`No existe un usuario con el correo ${correo}`, "no_encontrado");
  const contexto = await crearAuth(db, opciones).$context;
  const hash = await contexto.password.hash(claveNueva);
  await db.batch([
    db.update(schema.account).set({ password: hash, updatedAt: new Date() }).where(and(eq(schema.account.userId, u.id), eq(schema.account.providerId, "credential"))),
    db.delete(schema.session).where(eq(schema.session.userId, u.id)),
  ]);
}

export const resolverUsuarioDeAuth = (auth: Auth): ResolverUsuario => async (c) => {
  const sesion = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!sesion) return null;
  return { id: sesion.user.id, rol: (sesion.user as unknown as { rol: Rol }).rol };
};
