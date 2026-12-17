# Publicar la plataforma en internet (gratis)

> Si la plataforma se va a usar con datos reales de clientes, mira primero [docs/servidor-propio.md](servidor-propio.md): Vercel Hobby es solo para uso no comercial.

Resultado: un enlace (por ejemplo `https://estilo-oficina.vercel.app`) que abre la plataforma en computadora o celular, **sin pedir clave para mirar**. Para editar, cada persona entra con su usuario.

Piezas: **Vercel** (la página y el servidor), **Turso** (la base de datos) y **Vercel Blob** (fotos y planos).

> ⚠️ **Verifica antes de usar con datos reales de clientes** (no se pudo comprobar desde aquí):
> 1. **Vercel plan Hobby**: sus términos pueden limitar el uso a proyectos *no comerciales*. Lee https://vercel.com/legal/terms y https://vercel.com/pricing. Si no permite el uso de una empresa, hay que usar otra alternativa o el plan de pago.
> 2. Cuotas gratuitas actuales de Vercel Blob y Turso (almacenamiento, lecturas/escrituras): revísalas en sus páginas de precios.
> 3. Con el acceso abierto, **cualquiera que tenga el enlace puede ver** proyectos, planos y fotos. No compartas el enlace fuera de la empresa. Para cerrarlo después: variable `ACCESO_ABIERTO=false`.

## Lo que haces tú (≈ 30 minutos)

Nunca pegues claves ni tokens en el chat: van solo en los paneles de cada servicio y en el archivo `.env` de tu computadora.

### 1. Base de datos (Turso)
1. Crea cuenta en https://turso.tech y una base de datos (región cercana, p. ej. Virginia/São Paulo).
2. En el panel de la base copia la **URL** (`libsql://…`) y crea un **token** de acceso.

### 2. Archivo `.env` en tu computadora
Copia `.env.ejemplo` como `.env` y completa:
- `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` (paso 1).
- `BETTER_AUTH_SECRET`: una frase larga inventada por ti (32+ caracteres). Guárdala.
- `BETTER_AUTH_URL`: el enlace que tendrá la plataforma (lo sabrás en el paso 3; puedes completarlo después).

El `.env` **no se sube a GitHub** (está ignorado).

### 3. Vercel
1. Cuenta en https://vercel.com (entra con GitHub) → **Add New → Project** → importa `estilo-oficina-produccion`, rama `feat/piloto` (o la que uses como principal).
2. Vercel lee `vercel.json` solo. En **Environment Variables** agrega: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `BETTER_AUTH_SECRET` (la misma del `.env`) y `BETTER_AUTH_URL` (el enlace final del proyecto).
3. En la pestaña **Storage** crea un **Blob store** y márcalo **Public**; conéctalo al proyecto (Vercel agrega `BLOB_READ_WRITE_TOKEN` solo).
3b. (Opcional) **Fotos de productos**: para que «Buscar foto» en Almacén encuentre productos reales, agrega en Vercel las variables `GOOGLE_CSE_KEY` (clave de la API Custom Search, Google Cloud) y `GOOGLE_CSE_CX` (id de un buscador en https://programmablesearchengine.google.com con «Búsqueda de imágenes» activada y «Buscar en toda la Web»). Son 100 búsquedas al día gratis. Sin ellas se usa Openverse, que sirve poco para productos.
4. **Deploy**. Cuando termine, abre `https://TU-ENLACE/api/salud`: debe responder que está bien. Si `BETTER_AUTH_URL` no coincidía con el enlace, corrígelo y haz **Redeploy**.

### 4. Dejar lista la base (desde tu computadora, una sola vez)
En la carpeta del proyecto, con el `.env` completo:

```bash
bun install
bun run migrar      # crea las tablas en Turso
bun run usuarios    # crea un usuario por rol y muestra las claves UNA vez: guárdalas
bun run biblioteca  # carga materiales y los 6 modelos en borrador (sin proyecto)
```

### 5. Cargar la OP
Abre el enlace → **Entrar para editar** (con el usuario de Diseño) → en Proyectos, **Importar OP** y elige el PDF. Se lee en tu navegador, sin costo.

## Cada vez que se actualiza la plataforma
1. Sube los cambios a GitHub (Vercel publica solo).
2. Desde tu computadora, con el `.env` completo: `bun install` y `bun run migrar` (deja la base al día; se puede repetir).
3. Si se agregó un usuario nuevo (por ejemplo el administrador): `bun run usuarios`. Los que ya existen se omiten; solo se crean los que faltan.
4. Para cambiar las claves de todos o de algunos: `bun run claves correo@ejemplo.pe` (uno o varios correos) o `bun run claves --todos`. Muestra las nuevas una sola vez y cierra sus sesiones.

## Lista de comprobación tras publicar
- [ ] `/api/salud` responde.
- [ ] El enlace abre en modo «Solo lectura» sin pedir clave, en computadora y en celular.
- [ ] Entrar con un usuario funciona y «Salir» vuelve a solo lectura.
- [ ] **Subir una foto a un material y un plano a un modelo** funciona y se ve después. (La subida a Blob no pudo probarse de punta a punta fuera de Vercel: es la primera prueba real.)
- [ ] Importar la OP Z0100-164 crea el proyecto con sus ítems.

## Si algo falla
- «Configuración incompleta: …» en cualquier pantalla: falta una variable en Vercel; el mensaje dice cuál.
- No deja entrar / «origen no permitido»: `BETTER_AUTH_URL` no coincide con el enlace. Si usas un dominio propio, agrégalo en `ORIGENES_EXTRA`.
- Las subidas fallan: confirma que el Blob store es **Public** y está conectado al proyecto.

## Para el equipo técnico
- El servidor es una función única `api/index.mjs`, generada con `bun run empacar` y **versionada**. Tras cambiar código de `src/`, ejecuta `bun run empacar` y sube el cambio (una prueba lo exige).
- Las migraciones no corren solas en producción: `bun run migrar` tras cada cambio de `schema.ts`.
