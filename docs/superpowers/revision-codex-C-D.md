# Revisión de Codex: partes C y D y ampliaciones

Registro por rango (ver `rangos-revision-codex.md`). Cada hallazgo se verificó contra el código antes de corregirlo.

## Rango 3: `82493e7..d91ac10` (revisado 2026-12-08)

Verificación de Codex: 45 pruebas enfocadas pasan. No modificó el repositorio.

| Gravedad | Hallazgo | Verificado | Resultado |
|---|---|---|---|
| P1 | Los planos quedan accesibles sin sesión (`src/api/auth-middleware.ts:11-14`) | Cierto: con el acceso abierto, el visor anónimo cuenta como sesión para `GET /api/archivos/:id/url` y para las URL de imágenes del avance | **Riesgo aceptado por el dueño (2026-12-08):** se deja el acceso abierto por defecto y la advertencia en `docs/despliegue.md` y `docs/servidor-propio.md`. Solo es aceptable con datos de prueba. Antes de datos reales de clientes: `ACCESO_ABIERTO=false` (ver `resultados-del-piloto.md`) |
| P1 | Una OP de varias páginas se puede importar incompleta (`op-parser.ts:155`) | Cierto: el lector se detenía en la primera página de la tabla | **Corregido:** lee todas las páginas con encabezados repetidos y continúa la numeración |
| P2 | Un número de ítem ilegible oculta las filas siguientes (`op-parser.ts:67-71`) | Cierto: las filas quedaban fuera sin aviso | **Corregido:** se cuentan las filas sin leer (`filasSinLeer`), se avisa y la pantalla no deja crear el proyecto |
| P2 | La cantidad 0 falla después de subir el PDF (`op-parser.ts:147-153`) | Cierto: el servidor rechaza cantidad menor que 1 tras subir el archivo | **Corregido:** la cantidad 0 se trata como no legible y bloquea la creación con aviso |

Fuera del foco: el rediseño visual `367ec80` (tema claro forzado en `estilos.css`) no se revisó; queda para revisarlo por separado.

Con la OP real Z0100-164 el lector sigue leyendo 13 ítems y 0 filas sin leer. Correcciones en el commit `55ccfe5` (614 pruebas en verde).
