# Rangos para la revisión de Codex (partes C y D y ampliaciones)

- **Fecha:** 2026-12-08. Último commit revisable: `9ac3ccd`.
- **Ya revisado:** las partes A y B (`56db6e0` a `c86a11f`), con los hallazgos corregidos en `d9668a2`. Ver `docs/superpowers/revision-codex-partes-AB.md`.
- **Pendiente:** los 9 rangos de abajo. Cada uno es un diff de 18 a 52 archivos. Si ya revisaste alguno, salta su fila.
- **Cómo se usa:** para cada rango, pega a Codex el prompt de `docs/superpowers/review-prompt.md`, el rango y el foco de su fila, y la línea extra de abajo.

## Rangos

| N.º | Rango (`git diff <rango>`) | Qué contiene | Foco para Codex |
|---|---|---|---|
| 1 | `c86a11f..ab5fb01` | Estructura del frontend, login, pantallas de biblioteca, materiales y checklists | Que los hallazgos de la revisión A/B (`d9668a2`: archivos, invitación de usuarios, metal sin consumo) quedaron bien corregidos |
| 2 | `ab5fb01..82493e7` | Avance por ítem y área, fecha de entrega, imágenes; pantallas de proyecto, ítem y requerimiento | Cálculo del avance y de lo que falta; permisos por rol en las pantallas |
| 3 | `82493e7..d91ac10` | Demo local, **acceso abierto de solo lectura**, lector de la OP en PDF, importación con un clic | **Seguridad:** que el visor sin sesión no pueda escribir ni subir archivos; entradas del PDF que rompan el lector |
| 4 | `d91ac10..3142645` | Despliegue en Vercel con Turso y Blob | Secretos y variables de entorno; que no se publique `datos/` ni `.env`; función única |
| 5 | `3142645..97d655c` | Usuario administrador, archivar proyectos, avance por unidades, tipo de mueble, zoom y fichas desde la OP | Permisos del administrador; la ficha se asigna al ítem correcto (solo si cuadra la cantidad) |
| 6 | `97d655c..9b73560` | Restablecer claves por script, stock comprometido y lista de compras, etiquetas con QR | **Seguridad:** el script de claves; cuentas de stock comprometido entre proyectos; que el QR abra la pieza correcta |
| 7 | `9b73560..a5b9a79` | Estaciones de planta, despacho y entrega, panel de pendientes por rol | Reglas de unidades terminadas y despachadas (no pasarse de la cantidad); concurrencia |
| 8 | `a5b9a79..4fbab34` | Pautas de Karpathy (`AGENTS.md`), coherencia de tipo de mueble, fichas en proyectos ya importados | Falsos avisos de tipo de mueble; la carga de fichas no pisa las que ya existen |
| 9 | `4fbab34..9ac3ccd` | Clonar modelo, servidor propio en Mac con respaldo y launchd, 7 modelos de familias, bloqueo de liberación por tipo, foto con cámara | Clonar (códigos repetidos, copia completa); respaldo (no borra copias ajenas); carga de biblioteca repetible; archivos locales (rutas fuera de la carpeta) |

Orden sugerido si no hay tiempo para todos: **3, 4, 6, 9** (seguridad y datos), después 7, 2, 5, 8 y 1.

## Archivos generados (que Codex debe ignorar)

`api/index.mjs`, `api/.huella`, `bun.lock` y `src/db/migraciones/meta/*`. Para ver el diff sin ellos:

```bash
git diff c86a11f..ab5fb01 -- . ':!api/index.mjs' ':!api/.huella' ':!bun.lock' ':!src/db/migraciones/meta/*'
```

## Línea extra para cada revisión (de `AGENTS.md`)

Además de los defectos, señala los cambios que no se explican por el pedido o que sobran por complejidad (código, opciones o abstracciones que nadie pidió).

## Cómo registrar el resultado

Guarda lo que responda Codex en `docs/superpowers/revision-codex-C-D.md`, un apartado por rango con sus hallazgos o «sin hallazgos». Los defectos que se corrijan se commitean con el mensaje «fix: hallazgos de la revisión de Codex (rango N)».
