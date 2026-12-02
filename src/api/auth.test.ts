import { test, expect } from "bun:test";
import { Hono } from "hono";
import { crearApp } from "./app";
import { autenticar, guardia } from "./auth-middleware";
import { crearAuth, crearUsuarioInvitado, resolverUsuarioDeAuth, restablecerClave } from "./auth";
import { depsDePrueba } from "./prueba";
import type { VariablesApp } from "./tipos";
import { eq } from "drizzle-orm";
import { session, usuario } from "../db/schema";

test("una ruta protegida sin sesión responde 401", async () => {
  const app = crearApp(await depsDePrueba());
  expect((await app.request("/api/yo")).status).toBe(401);
});

test("con sesión, /api/yo devuelve el id y el rol", async () => {
  const app = crearApp(await depsDePrueba());
  const res = await app.request("/api/yo", { headers: { "x-rol": "diseno" } });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ id: "usuario-diseno", rol: "diseno" });
});

test("un rol sin permiso recibe 403 y uno con permiso, 200", async () => {
  const deps = await depsDePrueba();
  const app = new Hono<{ Variables: VariablesApp }>();
  app.use("*", autenticar(deps.resolverUsuario));
  app.put("/x", guardia("stock.editar"), (c) => c.json({ ok: true }));
  expect((await app.request("/x", { method: "PUT", headers: { "x-rol": "planta" } })).status).toBe(403);
  expect((await app.request("/x", { method: "PUT", headers: { "x-rol": "almacen" } })).status).toBe(200);
  expect((await app.request("/x", { method: "PUT" })).status).toBe(401);
});

test("el registro público está deshabilitado", async () => {
  const deps = await depsDePrueba();
  const auth = crearAuth(deps.db, { secret: "x".repeat(32), baseURL: "http://localhost" });
  const app = crearApp({ ...deps, autenticacion: auth });
  const antes = (await deps.db.select().from(usuario)).length;
  const res = await app.request("http://localhost/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost" },
    body: JSON.stringify({ name: "Intruso", email: "intruso@x.pe", password: "clave-larga-123", rol: "gerencia" }),
  });
  expect(res.status).toBeGreaterThanOrEqual(400);
  expect((await deps.db.select().from(usuario)).length).toBe(antes);
});

test("un usuario creado por invitación entra con correo y contraseña y su rol llega a /api/yo", async () => {
  const deps = await depsDePrueba();
  const secret = "y".repeat(32);
  await crearUsuarioInvitado(deps.db, { nombre: "Bruno", correo: "bruno@x.pe", clave: "clave-larga-123", rol: "diseno" }, { secret, baseURL: "http://localhost" });
  const auth = crearAuth(deps.db, { secret, baseURL: "http://localhost" });
  const app = crearApp({ ...deps, autenticacion: auth, resolverUsuario: resolverUsuarioDeAuth(auth) });

  const entrada = await app.request("http://localhost/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost" },
    body: JSON.stringify({ email: "bruno@x.pe", password: "clave-larga-123" }),
  });
  expect(entrada.status).toBe(200);
  const cookie = entrada.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

  const yo = await app.request("http://localhost/api/yo", { headers: { cookie } });
  expect(yo.status).toBe(200);
  expect(await yo.json()).toMatchObject({ rol: "diseno" });
});

test("una contraseña incorrecta no entra", async () => {
  const deps = await depsDePrueba();
  const secret = "z".repeat(32);
  await crearUsuarioInvitado(deps.db, { nombre: "Bruno", correo: "bruno@x.pe", clave: "clave-larga-123", rol: "diseno" }, { secret, baseURL: "http://localhost" });
  const app = crearApp({ ...deps, autenticacion: crearAuth(deps.db, { secret, baseURL: "http://localhost" }) });
  const res = await app.request("http://localhost/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost" },
    body: JSON.stringify({ email: "bruno@x.pe", password: "equivocada-123" }),
  });
  expect(res.status).toBeGreaterThanOrEqual(400);
});

test("un usuario con sesión no puede cambiarse el rol", async () => {
  const deps = await depsDePrueba();
  const secret = "w".repeat(32);
  await crearUsuarioInvitado(deps.db, { nombre: "Bruno", correo: "bruno@x.pe", clave: "clave-larga-123", rol: "diseno" }, { secret, baseURL: "http://localhost" });
  const auth = crearAuth(deps.db, { secret, baseURL: "http://localhost" });
  const app = crearApp({ ...deps, autenticacion: auth, resolverUsuario: resolverUsuarioDeAuth(auth) });
  const entrada = await app.request("http://localhost/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost" },
    body: JSON.stringify({ email: "bruno@x.pe", password: "clave-larga-123" }),
  });
  const cookie = entrada.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

  await app.request("http://localhost/api/auth/update-user", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost", cookie },
    body: JSON.stringify({ rol: "gerencia" }),
  });

  const yo = await app.request("http://localhost/api/yo", { headers: { cookie } });
  expect(await yo.json()).toMatchObject({ rol: "diseno" });
});

test("la invitación con un rol inválido falla sin dejar una cuenta creada", async () => {
  const deps = await depsDePrueba();
  const antes = (await deps.db.select().from(usuario)).length;
  await expect(crearUsuarioInvitado(deps.db, { nombre: "X", correo: "x@x.pe", clave: "clave-larga-123", rol: "root" as never }, { secret: "v".repeat(32), baseURL: "http://localhost" })).rejects.toThrow();
  expect((await deps.db.select().from(usuario)).length).toBe(antes);
});

test("invitar dos veces el mismo correo falla con un error claro y no cambia el rol del primero", async () => {
  const deps = await depsDePrueba();
  const o = { secret: "u".repeat(32), baseURL: "http://localhost" };
  await crearUsuarioInvitado(deps.db, { nombre: "Bruno", correo: "bruno@x.pe", clave: "clave-larga-123", rol: "diseno" }, o);
  await expect(crearUsuarioInvitado(deps.db, { nombre: "Otro", correo: "bruno@x.pe", clave: "otra-clave-123", rol: "gerencia" }, o)).rejects.toThrow();
  const [u] = await deps.db.select().from(usuario).where(eq(usuario.correo, "bruno@x.pe"));
  expect(u!.rol).toBe("diseno");
});

test("restablecer la clave: la nueva entra, la vieja ya no, y las sesiones abiertas se cierran", async () => {
  const deps = await depsDePrueba();
  const opciones = { secret: "x".repeat(32), baseURL: "http://localhost" };
  await crearUsuarioInvitado(deps.db, { nombre: "Ana", correo: "ana@prueba.pe", clave: "clave-vieja-1", rol: "planta" }, opciones);
  const auth = crearAuth(deps.db, opciones);
  const entrar = (clave: string) => auth.api.signInEmail({ body: { email: "ana@prueba.pe", password: clave } }).then(() => true, () => false);
  expect(await entrar("clave-vieja-1")).toBe(true); // deja una sesión abierta
  expect((await deps.db.select().from(session)).length).toBeGreaterThanOrEqual(2); // la del alta y la de esta entrada

  await restablecerClave(deps.db, "ana@prueba.pe", "clave-nueva-2", opciones);
  expect(await entrar("clave-nueva-2")).toBe(true);
  expect(await entrar("clave-vieja-1")).toBe(false);
  expect((await deps.db.select().from(session)).length).toBe(1); // solo la de la entrada nueva: la anterior se cerró
});

test("restablecer la clave de un correo que no existe da error claro", async () => {
  const deps = await depsDePrueba();
  await expect(restablecerClave(deps.db, "nadie@prueba.pe", "clave-nueva-2", { secret: "x".repeat(32), baseURL: "http://localhost" })).rejects.toThrow(/No existe/);
});
