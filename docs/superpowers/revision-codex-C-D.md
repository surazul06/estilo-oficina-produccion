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

## Rango 4: `d91ac10..3142645` (revisado 2026-12-08)

Codex: «No desplegaría `3142645` con planos reales de clientes». No modificó el repositorio. Exclusiones y migraciones: sin hallazgos (`.env` y `datos/` no están versionados y están en `.vercelignore`; correr las migraciones dos veces conserva los datos).

| Gravedad | Hallazgo | Verificado | Resultado |
|---|---|---|---|
| P1 | Cerrar la aplicación no vuelve privados los planos (`src/web/subida.ts:9`) | Cierto: los archivos se suben a Vercel Blob con `access: "public"`; con `ACCESO_ABIERTO=false` la API pide sesión, pero la dirección del archivo, si alguien la tiene, abre sin sesión | **Riesgo aceptado por el dueño (2026-12-08):** solo es aceptable con datos de prueba. **Tarea obligatoria antes de planos reales en Vercel:** Blob privado y una ruta de la API que sirva el archivo tras comprobar la sesión (con la Mac de la oficina no aplica: los archivos van a disco tras la API) |
| P1 | Se acepta una URL de otro almacén o de una subida inexistente (`src/api/archivos.ts:131-135`) | Cierto: solo se comprobaba la forma de la dirección | **Corregido:** al confirmar, se consulta a Blob con el token de este almacén (`head`); debe existir y ser del tipo reservado |
| P2 | El despliegue incluye otras dos entradas de función (`.vercelignore:1-6`) | Cierto: `api/entrada.ts` y `api/funcion.test.ts` estaban en `api/` | **Corregido:** añadidos a `.vercelignore` y una prueba exige que todo lo que haya en `api/` salvo `index.mjs` esté ignorado |
| P2 | La huella no verifica el paquete que se publica (`api/funcion.test.ts:20-22`) | Cierto: comparaba `code` con un archivo `.huella` aparte | **Corregido:** la huella va en la primera línea de `api/index.mjs` y la prueba la lee de ahí; se eliminó `api/.huella` |
| P2 | Falta el token de Turso y no se diagnostica (`src/produccion.ts:25-27`) | Cierto: el error salía opaco en la primera consulta | **Corregido:** «Falta TURSO_AUTH_TOKEN» al arrancar |
| P2 | La carga de producción puede escribir en la base local por error (`scripts/cargar-piloto.ts:10`) | Cierto: sin la variable, escribía en `local.db` sin avisar | **Corregido:** el script avisa y muestra siempre en qué base escribe |

**Antes de volver a desplegar en Vercel:** `TURSO_AUTH_TOKEN` debe estar en las variables de entorno del proyecto (si la base es remota ya hacía falta). Después del despliegue, probar subir un archivo desde la pantalla: la verificación con Blob y las exclusiones de `api/` no se probaron contra Vercel real.

## Rango 5: `3142645..97d655c` (revisado 2026-12-08)

Codex: permisos del administrador sin hallazgos (el rol recibe explícitamente permisos y transiciones; ningún rol sin permiso puede archivar); las fichas existentes no se pisan (la foto del modelo solo se escribe si está vacía); el avance nuevo rechaza negativos; sin código ajeno al pedido.

| Gravedad | Hallazgo | Verificado | Resultado |
|---|---|---|---|
| P1 | La cantidad de páginas no identifica las fichas (`src/domain/fichas-op.ts`) | Cierto: bastaba que el número de fichas igualara al de ítems | **Corregido:** cada ficha trae en su cajetín «Nombre» y «Cantidad»; si la cantidad o el tipo de mueble no cuadran con el ítem, no se asigna ninguna y el aviso dice cuál. Una ficha sin cajetín legible no contradice (se asigna por orden). No se probó con una OP real distinta a la del piloto |
| P2 | El avance puede superar la nueva cantidad (`src/api/rutas/items.ts`) | Cierto: al reabrir un ítem y bajar la cantidad | **Corregido:** no se puede bajar la cantidad por debajo de lo que Planta ya terminó (409) |
| P2 | Un subtipo mencionado cambia el tipo principal (`src/domain/tipo-mueble.ts`) | Cierto: «Silla … para escritorio» daba escritorio | **Corregido:** gana la palabra que aparece primero en la descripción |
| P2 | Una importación puede informar fallo después de crear el proyecto (`src/api/rutas/proyectos.ts`) | Cierto: la foto del modelo se escribía después del lote | **Corregido:** se escribe dentro del mismo lote (todo o nada). Sin prueba roja propia: el fallo no se puede provocar en las pruebas; queda cubierta por la prueba de que la foto se propaga |

## Rango 6: `97d655c..9b73560` (revisado 2026-12-08)

Codex: archivar/restaurar excluye y vuelve a incluir proyectos bien; la clave se guarda como hash; sin cambios ajenos al pedido.

| Gravedad | Hallazgo | Verificado | Resultado |
|---|---|---|---|
| P1 | Las claves se escriben en la salida estándar (`scripts/restablecer-claves.ts`) | Cierto en parte: mostrarlas una vez en pantalla es el diseño, pero se podían redirigir a un archivo o registro | **Corregido:** el script se niega si la salida no es una pantalla (no es un TTY) |
| P1 | Omitir el correo cambia las claves de todos | Cierto: `bun run claves` sin argumentos actuaba sobre todos | **Corregido:** hay que escribir `--todos` a propósito; sin argumentos muestra el uso. Un correo que no existe cancela todo sin cambiar nada. Probado a mano (sin prueba automática: el script necesita la base real) |
| P1 | Dos proyectos pueden comprar el mismo faltante dos veces (`src/api/calculo.ts`) | Cierto: cada proyecto descontaba lo de todos los demás, y la prueba existente fijaba ese comportamiento (7,3 planchas cada uno; se compraba el doble) | **Corregido:** solo reservan stock los proyectos que van *por delante* en la fila: primero la entrega más cercana (sin fecha, al final), luego el más antiguo. La suma de faltantes ahora es el faltante real. Cambia lo que ven Ventas y Almacén: el segundo proyecto de la fila es el que ve el faltante |
| P2 | El stock vencido aparece para confirmar y para comprar a la vez (`src/domain/compras.ts`) | Cierto | **Corregido:** un stock vencido solo se manda a confirmar con Almacén |
| P2 | Todos los QR de un ítem apuntan a la misma ficha (`src/web/pages/Etiquetas.tsx`) | Cierto: el QR no decía pieza ni versión | **Corregido a medias:** el QR lleva la pieza y la versión del despiece; la ficha del ítem marca la pieza en el despiece y avisa si la etiqueta es de una versión anterior. Sigue abriendo la ficha del ítem, no una página por pieza |

## Rango 7: `9b73560..a5b9a79` (revisado 2026-12-08)

Codex: sin hallazgos de permisos (ningún rol sin permiso escribe avances o despachos); el panel de pendientes filtra proyectos activos antes de armarse; no encontró un registro de «entrega» separado del despacho (no hay regla independiente que verificar); sin cambios ajenos al pedido.

| Gravedad | Hallazgo | Verificado | Resultado |
|---|---|---|---|
| P1 | Se puede despachar lo que aún no está terminado (`src/api/rutas/despachos.ts`) | Cierto: solo se comparaba con la cantidad del ítem | **Corregido:** solo se despacha lo que pasó la última estación de **todas** las áreas del ítem. La regla se comprueba también dentro del INSERT. La pantalla limita el campo a lo terminado. **Cambio de trabajo:** Planta debe anotar el avance antes de que Almacén despache |
| P1 | Se puede reducir el avance por debajo de lo ya despachado (`items.ts`) | Cierto | **Corregido:** una estación (o el área) no puede quedar por debajo de lo despachado, y la cantidad del ítem tampoco |
| P2 | La validación de estación queda fuera de la escritura | Cierto: se comprobaba la cantidad y luego se escribía | **Corregido:** las reglas (no más que la cantidad, no menos que lo despachado, orden de estaciones) van dentro del propio INSERT |
| P2 | Estaciones y resumen del área pueden desincronizarse | Cierto: eran escrituras sueltas, sin lote | **Corregido:** estaciones y resumen se escriben en un solo lote y el resumen se calcula en la base a partir de las estaciones |
| P2 | Se puede marcar una etapa posterior sin completar las anteriores | Cierto | **Corregido:** una estación no puede tener más unidades que la anterior ni menos que la siguiente. «Todas» en Canteado con el Corte vacío ahora se rechaza con mensaje |

Aparte: el control de unidades de Planta se quedaba mostrando un número rechazado por el servidor (por ejemplo «10 de 10») aunque no se había guardado; ahora vuelve a lo guardado. Las reglas dentro del INSERT las probé en secuencia, no con dos usuarios reales a la vez.

## Rango 2: `ab5fb01..82493e7` (revisado 2026-12-08)

Codex: permisos por rol sin hallazgos (los controles de avance y fecha solo aparecen con el permiso); las fotos de modelo y material rechazan un PDF y guardan el identificador, no la dirección temporal; sin división por cero y los ítems sin aprobar se cuentan aparte; sin cambios ajenos al pedido. Límite que él mismo señala: no comprobó que el archivo de una foto pertenezca al ítem o modelo elegido (esa asociación no está en la validación; hoy cualquier imagen válida se puede asignar).

| Gravedad | Hallazgo | Verificado | Resultado |
|---|---|---|---|
| P1 | El avance anterior se reutiliza al aprobar una revisión nueva (`src/api/avance.ts`) | Cierto: reabrir un ítem borraba la versión congelada pero dejaba el avance y los despachos | **Corregido con una regla, sin borrar datos:** un ítem aprobado con avance de Planta o despachos no se reabre; antes, Almacén anula los despachos y Planta deja el avance en 0 (con las herramientas que ya existen). **Decisión de trabajo a confirmar con el dueño** |
| P2 | Los días restantes cambian a una hora incorrecta en Perú (`src/domain/avance.ts`) | Cierto: la fecha se guarda como medianoche UTC y se restaba con la hora de ahora (a las 19:00 de Lima ya contaba un día menos) | **Corregido:** se compara la fecha de calendario de la entrega con la fecha de hoy en Lima (UTC−5) |
| P2 | La ficha puede combinar datos de dos proyectos (`src/web/pages/Item.tsx`) | Cierto: con `/proyectos/A/items/<ítem de B>` se mezclaban datos | **Corregido:** si el ítem no es del proyecto de la dirección, avisa y ofrece abrirlo en el suyo |
| P2 | Un cambio concurrente puede alterar el plano validado (`src/api/rutas/modelos.ts`) | Cierto, y el despiece tenía el mismo problema | **Corregido:** el plano se cambia con la condición «sigue en borrador» dentro del UPDATE; el despiece va en un lote atómico cuya primera sentencia falla a propósito si la versión ya se validó. La guarda se probó, la carrera con dos personas a la vez no |

## Rango 9: `4fbab34..9ac3ccd` (revisado 2026-12-08)

Codex: clonación completa (versión validada o la más reciente, filas nuevas para piezas y accesorios, referencias de plano e imagen); la cámara comprueba tamaño y firma del contenido en el servidor (la firma no es una validación completa del archivo); `VACUUM INTO` da una copia consistente de la base en uso; sin cambios ajenos al pedido. Límites que él mismo señala: no probó el servidor real de la oficina, la restauración completa ni los permisos de launchd, y no hizo una prueba adversarial del acceso anónimo a archivos.

| Gravedad | Hallazgo | Verificado | Resultado |
|---|---|---|---|
| P1 | La retención puede borrar carpetas ajenas (`src/respaldo.ts`) | Cierto: borraba toda carpeta con nombre `AAAA-MM-DD_HHMM` aunque no fuera un respaldo | **Corregido:** solo borra las que además tienen su `estilo.db` dentro |
| P1 | Un enlace simbólico permite leer fuera de archivos (`src/api/archivos.ts`) | Cierto: `readFile` seguía el enlace | **Corregido:** solo se sirve un archivo común (`lstat`); el respaldo tampoco copia enlaces simbólicos |
| P2 | El clon acepta códigos que solo difieren en mayúsculas | Cierto (y crear un modelo nuevo tenía el mismo hueco) | **Corregido en ambos:** el código se compara sin mayúsculas ni espacios de los bordes |
| P2 | Un fallo deja un clon parcial que no se puede reintentar | Cierto: modelo, versión, piezas y accesorios eran inserciones sueltas | **Corregido:** todo en un solo lote (o queda completo o no queda nada); probado con una falla real forzada en el último paso |
| P2 | La biblioteca no recupera una carga base incompleta (`piloto-op164.ts`) | Cierto: bastaba que existiera *un* modelo base para no cargar ninguno | **Corregido:** se compara modelo por modelo por código; completa los que quedaron sin versión o con su borrador propuesto vacío; un borrador que Diseño ya editó no se toca |
| P2 | La copia puede completar o modificar una carpeta preexistente | Cierto: `mkdir` recursivo y `cp` mezclaban | **Corregido:** el respaldo se arma en una carpeta temporal y recién al final recibe su nombre; si el nombre ya existe, falla sin tocarla |
| P2 | El respaldo no es consistente entre base y archivos | Parcial: la base ya se copiaba antes que los archivos (todo archivo que la copia de la base menciona está en la copia de archivos), pero un archivo podía copiarse a medio escribir | **Corregido:** la subida local escribe en un temporal y lo enlaza con su nombre (sin sobrescribir), y el respaldo ignora temporales. Sigue siendo cierto que no es una instantánea atómica de todo el conjunto: una subida en curso en el momento del respaldo puede faltar en la copia |
| P2 | El bloqueo por tipo puede rechazar el modelo correcto (`items.ts`, al liberar) | Parcial: en la captura solo se veía el título del hallazgo, no su detalle. Encontré la causa que sí se puede reproducir: «armario» y «casillero/locker» se tomaban como tipos distintos | **Corregido solo eso:** armario y casillero son una misma familia (como ya lo eran anaquel, estante y librero). **Pendiente de decidir con el dueño:** «mesa» vs «escritorio» y «banca» vs «taburete» siguen siendo tipos distintos (una mesa de cómputo con el modelo de un escritorio se rechaza); no los uní porque puede ser justo el error que el control debe atajar |

Aparte: la comparación de códigos sin mayúsculas se prueba en secuencia; dos clones simultáneos con códigos que difieren solo en mayúsculas podrían pasar (el código exacto repetido sí lo ataja el índice único de la base).

**Decisión del dueño sobre el bloqueo por tipo (2026-12-08), tras leer la norma del Minedu.** La norma base es la RVM 164-2020-MINEDU, modificada por la 019-2023 y la 172-2026. Clasifica el mobiliario en silla, mesa, escritorio, mueble de guardado/exhibición y mueble de apoyo (art. 8.1). Banca y taburete son tipos de silla (9.1.5, 9.1.7); un «escritorio para computadora» es el mueble con soporte para CPU y teclado (9.3.2). Cambios: (1) banca y taburete son una misma familia; (2) una descripción «mesa» que menciona CPU o teclado puede llevar un modelo de escritorio. Mesa común y escritorio siguen siendo distintos, y escritorio con modelo de mesa también. Efecto colateral aceptado: el emparejamiento automático ahora puede proponer un escritorio para una mesa con CPU (se actualizó su prueba, que fijaba lo contrario). De la RVM 172-2026 también: el rotulado debe llevar tipo de mobiliario (ej. «silla A1») y año de fabricación (6.4.5); no se revisó si las etiquetas lo cumplen.

## Rango 8: `a5b9a79..4fbab34` (revisado 2026-12-09)

Codex: la ruta de fichas exige el permiso `item.cargar` y valida que el registro sea una imagen (no prueba que los bytes se hayan subido ni que la imagen corresponda al ítem); no hizo pruebas de mutación; sin cambios ajenos al pedido ni abstracciones innecesarias.

| Gravedad | Hallazgo | Verificado | Resultado |
|---|---|---|---|
| P1 | Descripciones repetidas asignan la misma ficha a dos ítems (`CargarFichas.tsx`) | Cierto: el mapa descripción → número se quedaba con el último | **Corregido:** si una descripción se repite en la OP o en el proyecto, esos ítems no se asignan y se avisa «asígnales su ficha a mano». No se intenta adivinar por orden |
| P1 | Una ficha existente puede ser sobrescrita durante la carga (`items.ts`) | Cierto: el servidor escribía sin comprobar; solo la pantalla filtraba | **Corregido:** la carga masiva manda `soloSiVacia` y el servidor responde 409 si el ítem ya tiene ficha; la pantalla lo cuenta aparte («ya tenía ficha y no se tocó»). Reemplazar a mano sigue siendo posible |
| P2 | La foto del modelo incompatible sigue apareciendo (`avance.ts`) | Ya corregido en `bb62680`, posterior al commit que revisó Codex (`4fbab34`) | Comprobado con una mutación: quitando la condición, la prueba falla |
| P2 | Los caminos de creación y edición aceptan modelos incompatibles | Cierto: solo se frenaba al aprobar y al liberar | **Corregido:** crear ítem, editar (modelo o descripción) e importar la OP rechazan con 409 un modelo de otro tipo de mueble. Efecto de trabajo: Diseño ya no puede enlazar un ítem a un modelo de otro tipo ni siquiera para corregirlo después |
| P2 | Una descripción con componente de otro tipo bloquea el modelo correcto (`tipo-mueble.ts`) | Parcial: la captura no mostró el detalle. Reproduje la clase de caso: un mueble nombrado como acompañante o parte de un conjunto | **Corregido con una regla:** los muebles nombrados tras «para, con, junto, tipo, sobre, bajo…» son acompañante o destino, no el principal; un conjunto («mesa y silla») acepta el modelo de cualquiera de los dos. «Silla para escritorio» sigue sin aceptar un escritorio. Es una heurística, no una clasificación exacta |
| P2 | La sugerencia ignora la categoría real del modelo (`ImportarOP.tsx`) | Cierto: la pantalla no pasaba la categoría al emparejamiento | **Corregido:** se pasa la categoría; probado con un modelo de categoría «silla» que ya no se sugiere para un escritorio |

Aparte: tres pruebas de «días restantes» y «entrega vencida» fallaban entre las 00:00 y las 05:00 UTC porque dependían de la hora del día (se vio a las 01:32 UTC); ahora usan solo la fecha de Lima. Las pruebas que armaban un ítem desajustado por la API pasaron a simular datos antiguos directamente en la base. Codex señala que no probó que los bytes de la ficha se hayan subido ni que la imagen corresponda al ítem: sigue sin verificarse.

## Rango 1: `c86a11f..ab5fb01` (revisado 2026-12-09)

| Gravedad | Hallazgo | Verificado | Resultado |
|---|---|---|---|
| P1 | Cerrar sesión ocultaba un fallo del servidor (`sesion.tsx`) | Cierto: el error se tragaba y la pantalla volvía a leer la sesión como si todo hubiera salido bien | **Corregido:** si el servidor no cierra la sesión, se muestra «No se pudo cerrar la sesión…» y la sesión sigue visible. Probado con un 500 en `sign-out` |
| P1 | Las revisiones no guardaban con qué versión del checklist se hicieron (`checklists.ts`) | Cierto: la pantalla de Checklists decía que las revisiones viejas conservaban su versión, pero no había dónde guardarla | **Corregido:** nueva columna `checklist_version` en `revision` (migración 0012); cada revisión nueva guarda la versión vigente. Las revisiones anteriores quedan en «sin dato» y el texto de la pantalla lo dice |
| P1 | Una pieza sin consumo cargado desaparecía del requerimiento (`explosion.ts`) | Cierto: `continue` silencioso. Los materiales con optimizado de Planta no eran el problema; sí los que no tenían ni consumo ni optimizado | **Corregido:** el cálculo devuelve `sinConsumo` (piezas aprobadas sin consumo y sin optimizado vigente) y la pantalla de Requerimiento muestra «Requerimiento incompleto…» con la lista. No se inventa una cifra |
| P2 | Una respuesta 2xx que no es JSON se aceptaba como dato (`api.ts`) | Cierto: `res.json().catch(() => null)` devolvía `null` | **Corregido:** un éxito con cuerpo que no es JSON (p. ej. una página HTML de un proxy) es «Respuesta inesperada del servidor»; un 204 sigue siendo válido |
| P2 | El texto interno del servidor se mostraba también en errores 5xx (`api.ts`) | Cierto | **Corregido:** el texto propio del servidor solo se muestra en 4xx (errores de negocio); en 5xx sale el mensaje genérico |
| P2 | El stock aceptaba decimales en unidades que no se parten (`materiales.ts`) | Cierto: `z.number().min(0)` | **Corregido:** si el material se compra por plancha, barra, unidad, pieza, juego, par, caja, paquete, rollo, tubo o bolsa, la cantidad debe ser entera (400 con mensaje; el campo de la pantalla avanza de 1 en 1). Kilo, metro, litro, etc. admiten decimales. La lista de unidades enteras es una decisión mía: si usan otra unidad discreta, se agrega en `src/domain/unidades.ts` |

Aparte: `ErrorApi` con 4xx sigue mostrando el mensaje del servidor; si algún error de negocio devolviera 5xx, saldría el genérico. Las pruebas de red de `api()` usan respuestas simuladas, no un servidor real.
