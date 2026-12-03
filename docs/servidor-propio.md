# Plataforma en una Mac de la oficina (gratis)

Resultado: la plataforma corre en una Mac de la oficina y se abre desde cualquier computadora o celular **conectado a la misma red** (por ejemplo `http://mac-oficina.local:3000`). La base de datos y los archivos están en esa Mac; no hay cuota ni términos de terceros de por medio.

Se enciende sola cuando la Mac inicia sesión, se vuelve a levantar si se cae, y hace un respaldo todos los días.

> ⚠️ **Límites que debes conocer**
> - Si la Mac está apagada, dormida o sin internet/red, **nadie entra**. Debe quedar siempre encendida (paso 6).
> - **Fuera de la oficina no se entra** con esta guía. Si más adelante se necesita (por ejemplo, ver el avance desde casa), se agrega aparte.
> - Los respaldos están en la misma Mac. Si la Mac se daña, se pierden también. Copia la carpeta de respaldos a un disco externo o a otra computadora cada semana (paso 7).
> - Los datos de la versión de Vercel/Turso **no se pasan solos**: se empieza con la base vacía (paso 4). Si ya hay datos reales que conservar, avísame antes.

## Qué hace falta
- Una Mac que quede encendida en la oficina, conectada al router (mejor por cable).
- Acceso al repositorio de GitHub desde esa Mac.

## 1. Programas (una sola vez)
En la aplicación **Terminal** de la Mac, un comando a la vez:

```bash
xcode-select --install
```

```bash
curl -fsSL https://bun.sh/install | bash
```

Cierra la Terminal y ábrela de nuevo. Descarga el proyecto (si ya lo tienes en esa Mac, salta este paso):

```bash
git clone git@github.com:surazul06/estilo-oficina-produccion.git
```

```bash
cd estilo-oficina-produccion
```

## 2. Nombre de la Mac y archivo `.env`
1. **Ajustes del Sistema → General → Compartir** → abajo, **Nombre de host local**: ponle algo simple, por ejemplo `mac-oficina`. La dirección será `http://mac-oficina.local:3000`.
2. Copia `.env.ejemplo` como `.env` y complétalo con la sección «Servidor propio (Mac)». **No pegues claves en el chat.**

## 3. Preparar el programa

```bash
bun install
```

```bash
bun run build
```

## 4. Preparar la base (una sola vez)

```bash
bun run migrar
```

```bash
bun run usuarios
```

`usuarios` muestra las claves de cada rol **una sola vez**: guárdalas.

```bash
bun run biblioteca
```

Luego, desde la plataforma, entra con Diseño y usa **Importar OP** para cargar la OP.

## 5. Probar y dejarlo andando solo
Primero una prueba a mano:

```bash
bun run servidor
```

Abre `http://localhost:3000`: debe verse la plataforma. Para detenerlo, `Ctrl + C`. Si todo está bien, déjalo instalado como servicio:

```bash
bun run instalar-servicio
```

Desde ese momento arranca solo cada vez que inicias sesión en la Mac. Desde otro dispositivo de la oficina abre `http://mac-oficina.local:3000` (si un celular Android no abre la dirección con `.local`, usa la dirección con números que muestra `bun run servidor`, y pide en el router que esa dirección quede fija para la Mac).

## 6. Que la Mac no se duerma
```bash
sudo pmset -c sleep 0
```

(Pide la clave de la Mac.) Además, en **Ajustes del Sistema → Batería/Energía** activa **«Arrancar automáticamente después de un corte de energía»** si aparece, y deja la sesión abierta (no cerrarla).

## 7. Respaldos
- **Automático:** todos los días a las 20:30 se copia la base y los archivos a `~/Respaldos-EstiloOficina/AAAA-MM-DD_HHMM` (se guardan los últimos 14).
- **Una vez por semana:** copia esa carpeta a un disco externo o a otra computadora.
- **A mano, cuando quieras:**

```bash
bun run respaldo
```

**Restaurar** (si algo se daña): quita el servicio con `bun run instalar-servicio quitar`, copia `estilo.db` del respaldo a `datos/estilo.db` y la carpeta `archivos` a `datos/archivos`, y vuelve a ejecutar `bun run instalar-servicio`.

## Cada vez que se actualiza la plataforma
```bash
git pull
```

```bash
bun install
```

```bash
bun run build
```

```bash
launchctl kickstart -k gui/$(id -u)/pe.estilooficina.servidor
```

El reinicio deja la base al día solo (no hace falta `bun run migrar`).

## Si algo falla
- No abre la página: mira si el servicio está vivo con `launchctl print gui/$(id -u)/pe.estilooficina.servidor` o lee los registros en `~/Library/Logs/EstiloOficina/servidor.log`.
- «No se pudo iniciar: Falta …»: falta una variable en `.env`; el mensaje dice cuál.
- No deja entrar / «origen no permitido»: abres la plataforma con una dirección distinta de las conocidas. Agrégala en `ORIGENES_EXTRA` en `.env` y reinicia.
- Quieres que **solo entren con usuario** (que sin sesión no se vea nada): pon `ACCESO_ABIERTO=false` en `.env` y reinicia. Con el valor por defecto, cualquiera en la red de la oficina puede **mirar** (no editar).
- Para quitar el arranque automático: `bun run instalar-servicio quitar`.
- Dentro de la oficina la conexión es HTTP simple (sin cifrar): no uses esta plataforma desde redes Wi-Fi públicas.
