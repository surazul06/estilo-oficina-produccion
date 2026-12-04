# Plataforma de producción y despiece de mobiliario educativo: diseño del piloto

- **Empresa:** Estilo Oficina Perú S.A.C.
- **Fecha:** 2026-11-30
- **Estado:** borrador para aprobación del dueño del proyecto. Nada se construye hasta que se apruebe.
- **Idioma de la interfaz y de los datos:** español (Perú).
- **Actualización 2026-12-04:** la sección 15 recoge lo construido después de este diseño y los puntos que ya no coinciden con el texto de arriba. Las secciones 1 a 14 se conservan como estaban para dejar constancia de lo decidido.

## 1. Intención y por qué

Estilo Oficina fabrica mobiliario educativo (mesas, sillas, escritorios, armarios, estantes) para constructoras y entidades del Estado. Cada proyecto trae decenas de ítems y entre 200 y 300 o más muebles. Hoy el proyecto llega como PDF y circula impreso.

**El cuello de botella no es fabricar. Es revisar y validar cada ficha técnica, plano o diseño contra la resolución del Ministerio de Educación.** Cuando la constructora o el comprador envía el archivo con errores, Diseño tiene que revisar mueble por mueble, corregir, validar o aprobar. Recién con todo confirmado se puede pasar a fabricación, repartir el trabajo entre melamina y metal y seguir el avance.

El despiece (piezas, materiales, accesorios, cantidades) hoy vive en el mismo PDF y en la cabeza del jefe de planta. Algunos muebles se optimizan con un programa de computadora y otros a mano. No existe una fuente única y estructurada.

**Idea central:** los modelos de mueble se repiten bastante entre proyectos (el MINEDU estandariza gran parte del mobiliario). Entonces se valida y despieza **cada modelo una sola vez** y se guarda en una biblioteca. Revisar un proyecto nuevo pasa de "comprobar la norma desde cero" a "comprobar que lo enviado coincide con nuestro modelo aprobado". Esa es la palanca que destraba el cuello de botella.

## 2. Quién la usa

| Rol | Persona hoy | Qué hace en la plataforma |
|---|---|---|
| Diseño | Bruno Guzmán (Jefe de Diseño) y arquitectos | Mantiene la biblioteca de modelos, revisa y aprueba cada ítem, anota observaciones |
| Coordinación | Wagner García | Libera a producción lo aprobado técnicamente (ver sección 6) |
| Planta | Adolfo García (Jefe de Planta; melamina), Osmary (Metal) | Ven qué fabrican y qué parte les corresponde. Adolfo registra el requerimiento optimizado de tableros y tubos |
| Almacén | Miguel Calixtro | Entrega los accesorios de cada proyecto y mantiene el stock de materiales (a mano en el piloto) |
| Ventas | Vendedores | Registran el proyecto y consultan su estado |
| Gerencia | Gerencia | Visión general; interviene por excepción |

Los nombres son los vigentes hoy. El sistema trabaja con **roles**, no con personas, para que un cambio de puesto no obligue a reescribir nada.

## 3. Objetivos, no objetivos y antiobjetivos

**Objetivos del piloto**
1. Reducir el tiempo y las idas y vueltas de la revisión técnica de un proyecto.
2. Tener el despiece de cada modelo estructurado, validado y con su plano a la vista.
3. Dado un proyecto aprobado, saber automáticamente **qué y cuánto se fabrica**, qué piezas y accesorios lleva, de qué material, y **qué área (melamina o metal) hace cada parte**.
4. Calcular el requerimiento total de materiales y compararlo con el stock registrado.
5. Eliminar la impresión de planos para controlar el proyecto: se ven en pantalla.

**No objetivos del piloto** (fase 2 o posterior, ver sección 11)
- Tablero Kanban con etapas detalladas por estación (corte, canteado, armado, soldado, pintura…) y tiempos estándar medidos.
- Cálculo de fecha de entrega por capacidad de taller.
- Descuento automático de stock al fabricar.
- Notificaciones automáticas por la API de WhatsApp Business.
- Lectura de planos con IA para pre-llenar el despiece.
- Verificador automático de normas MINEDU a partir del PDF.
- Integración con el programa de optimización de cortes.
- Facturación, cobranza, ventas y proceso comercial (ya cubiertos por el procedimiento EO-PR-VEN-001).

**Antiobjetivos** (aunque funcione técnicamente, sería un fracaso si)
- Fabricar con una ficha que nadie validó.
- Mostrar una cifra de materiales o de tiempo que parece exacta pero está inventada. La plataforma debe indicar cuándo un dato es estimado o editado a mano.
- Que Diseño tarde más en revisar con el sistema que sin él.
- Que el sistema dependa de una sola persona que lo entiende.
- Que cambiar un modelo mañana altere un proyecto ya aprobado.

## 4. Restricciones

- Se usa desde PC en oficina, tablet en taller y celular, incluso abriendo un enlace desde WhatsApp. Sin instalar programas y sin licencias por usuario. Una aplicación web responsiva (PWA).
- Presupuesto cercano a cero en el piloto: capas gratuitas.
- No hay hoy inventario digital ni tiempos de fabricación medidos. El piloto no puede depender de ellos.
- El equipo ya usa Vercel y GitHub (el directorio "¿A quién consulto?" corre ahí).
- Los planos y PDF son documentos de clientes. El acceso requiere inicio de sesión. No se publican en abierto.
- No se cargan en la plataforma datos personales del equipo (DNI, teléfonos) ni de terceros.
- **No se exige uso sin conexión** (mi decisión). La PWA es instalable y funciona con una conexión normal; no hay sincronización offline en el piloto.
- Las funciones serverless de Vercel limitan el cuerpo de una petición a 4,5 MB. Los PDF y fotos se suben **directamente al almacenamiento**, no a través de la API.

## 5. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| A. No-code (Airtable o similar) | Se monta en días, lo edita Diseño sin programar, barato | La explosión a varios niveles (proyecto, ítem, pieza, material) se enreda; el cruce con stock queda justo; se queda corto al crecer |
| **B. Aplicación web a medida con base de datos (elegido)** | Hace exactamente este flujo; la explosión y el stock salen naturales; escala; se conecta con lo ya montado | Es software que alguien debe construir y mantener |
| C. Comprar un MRP (Katana u otro ERP) | Ya trae lista de materiales y producción | Mensualidad por usuario, curva de aprendizaje y no entiende la revisión contra la resolución MINEDU |

**Elegido:** B, como piloto acotado a un proyecto real y unos 5 modelos. El dueño del proyecto lo eligió al proponer el stack de aplicación web.

**Despliegue.** El dueño propuso una mezcla (Bun, Cloudflare, Vercel, Turso). Dos caminos coherentes:
1. **Serverless (mi recomendación):** frontend React en Vercel, API Hono como funciones en Vercel, base de datos en Turso, archivos en Vercel Blob o Cloudflare R2. Todo en capa gratuita y sobre lo que ya usan.
2. **Un solo servidor:** Bun, Hono y SQLite en Railway con disco persistente, unos US$5 al mes.

> **Confirmado por el dueño del proyecto (2026-11-30): despliegue en Vercel** (camino 1). Un archivo SQLite local **no sobrevive** en Vercel (disco efímero), por eso la base de datos va en Turso.

## 6. Flujo del piloto

El flujo reproduce el proceso real: llega el proyecto, Diseño revisa cada ítem contra la biblioteca y la resolución, se corrige lo que viene mal, y solo lo aprobado avanza.

```
Proyecto creado ─> Ítems cargados ─> Revisión de Diseño por ítem
                                          │
              ┌───────────────┬───────────┴────────────┐
         Conforme        Variante válida        No conforme
      (coincide con    (se crea modelo o       (queda "Observado",
       un modelo        nueva versión)          se corrige y se
       aprobado)                                re-sube el PDF)
              └───────────────┴───────────┬────────────┘
                                   Aprobado técnico
                                          │
                              Liberado a producción
                                          │
                  Explosión de materiales + asignación melamina / metal
```

**Estados de un ítem:** `Por revisar` → `Observado` → `Aprobado técnico` → `Liberado a producción`.

**Candado:** un ítem que no esté `Aprobado técnico` no entra en el cálculo de materiales ni se puede asignar a planta. Un ítem que no esté `Liberado a producción` no aparece como trabajo para Planta.

**Quién mueve cada estado** (mi propuesta, coherente con el procedimiento de ventas donde Wagner es la compuerta de 24 horas):
- Diseño marca `Observado` y `Aprobado técnico`.
- Coordinación (Wagner) marca `Liberado a producción`. **Confirmado (2026-11-30):** Wagner libera, pero este paso queda **en espera**: se construye y se activa cuando el resto del sistema esté armado.
- Gerencia solo interviene por excepción. Esto evita volver a concentrar decisiones en Gerencia.

**Congelado de versión.** Al aprobar un ítem se congela la versión del modelo usada. Si el modelo cambia después, los proyectos ya aprobados no se mueven.

**Cambios después de aprobar (mi decisión).** Si la constructora envía un plano corregido o cambia una cantidad después de `Aprobado técnico` o `Liberado`, el ítem se **reabre**: pasa a `Por revisar` con un número de revisión nuevo y se conserva todo el historial. Mientras no se vuelva a aprobar, el ítem queda fuera del requerimiento de materiales. Un cambio de cantidad cuenta como reapertura. El piloto no calcula "cantidades en curso".

**Retrocesos (mi decisión).** Diseño puede devolver un ítem a `Observado` y Coordinación puede quitarle la liberación. Ambos escriben el motivo, que queda en el historial.

**Digitalización de proyectos sin archivo digital.** Se sube una foto del plano o ficha como imagen de referencia y se teclea el despiece del modelo una vez. La foto sirve para ver, el despiece escrito es el que calcula.

## 7. Modelo de datos

Entidades y campos esenciales. Los nombres exactos y tipos los define quien construya, pero estas relaciones y reglas son parte del diseño.

- **material**: nombre, tipo (tablero, tubo, accesorio, pintura, otro), unidad de compra (plancha, barra de 6 m, kg, unidad), unidad de consumo, factor de conversión entre ambas, **porcentaje de merma**, si es un tablero, **espesor en mm** (18 por lo general; también 25 y 36; cada espesor es un material distinto) y **tamaño de plancha** (largo y ancho en mm; en los ejemplos de Planta, 2440 × 2150).
- **stock**: material, color (puede ser ninguno), cantidad y fecha de actualización. Almacén lo edita a mano. En los tableros se cuenta por planchas y color: por ejemplo, 5 planchas negro, 10 Griss y 3 Rovere.
- **modelo**: código, nombre, nivel (inicial, primaria, secundaria), categoría (mesa, silla, escritorio, armario, estante), versión vigente.
- **versión de modelo**: modelo, número de versión, estado (borrador, validada, obsoleta), referencia a la norma, archivo del plano, quién validó y cuándo, notas.
- **pieza** (despiece): versión de modelo, nombre, **área responsable (melamina, metal o tercero)**, material, cantidad por unidad, medidas (largo, ancho, espesor en mm), notas. **Las piezas de melamina llevan además** si se respeta la veta (sí o no), el canto de cada lado (L1 y L2 a lo largo, A1 y A2 a lo ancho: sin canto, delgado o grueso) y las ranuras (lado, distancia, espesor, profundidad), igual que el listado de piezas que Planta llena a mano.
- **accesorio/insumo por modelo**: versión de modelo, material, cantidad por unidad, unidad.
- **proyecto**: nombre de la obra, constructora o entidad, código, fecha de entrega comprometida, **norma aplicable**, estado.
- **ítem de proyecto**: proyecto, descripción solicitada, cantidad, versión de modelo enlazada (puede estar vacía mientras se revisa), versión congelada al aprobar, estado, archivo fuente (PDF o foto).
- **revisión**: ítem, quién revisó, resultado, observaciones, checklist de norma marcado, fecha. Cada revisión se conserva: no se sobrescribe.
- **archivo**: tipo (PDF, foto), ubicación de almacenamiento, quién lo subió y cuándo.
- **usuario**: nombre, rol.

**Regla de la explosión de materiales** (para ítems `Aprobado técnico`):

```
requerimiento(material) = Σ sobre ítems aprobados
        cantidad_ítem × cantidad_por_unidad(material) ÷ factor_conversión × (1 + merma)
faltante(material) = max(0, requerimiento − stock)
```

La **asignación por área** sale de la pieza: cada pieza lleva su área, por lo que la parte de melamina y la parte de metal de un ítem se derivan sin decidirlo a mano.

La merma es una aproximación editable por material. No sustituye al cálculo de optimización de cortes. Cuando un dato es estimado o editado a mano, la pantalla lo señala.

**Reglas de datos que fija este diseño** (todas son mis decisiones, a revisar):
- **Un modelo es una lista plana** de piezas y accesorios. No hay subensambles en el piloto. Una variante (otra medida, izquierda o derecha) es una versión o un modelo distinto. El color y el acabado **no** son variantes (ver más abajo). **Un ítem de proyecto corresponde exactamente a un modelo.** Un conjunto (mesa y silla) son dos ítems.
- **Quién calcula cada material (confirmado por el dueño del proyecto, 2026-11-30):**
  - **Tableros y tubos (melamina y metal):** el requerimiento real lo calcula **Planta (Adolfo) con la optimización de cortes**, por material y color, para el conjunto del proyecto. Planta lo registra en la plataforma como *requerimiento optimizado* (planchas, barras). El sistema no optimiza cortes.
  - **Accesorios e insumos** (regatones, tornillos, tapatornillos, cornifix, deslizadores, correderas, jaladores, chapas): salen del despiece del modelo por la cantidad del ítem. **Almacén los entrega.**
  - Además, el sistema muestra una **estimación** de tableros y tubos (consumo por unidad por cantidad, con merma) solo como referencia y para contrastarla con lo optimizado. Cuando existe el optimizado, manda el optimizado.
  - La optimización depende del lote completo (mismo material y color de todos los ítems del proyecto), no de una unidad. Por eso se registra por proyecto, no por modelo.
- **Las medidas y los cantos de las piezas de melamina son datos funcionales:** de ellos salen el listado de piezas a cortar y los metros de canto. El tapacanto y la pintura son materiales como cualquier otro (en m y en kg); los metros de canto delgado y grueso se calculan de los cantos marcados en cada pieza.
- **Verificación del optimizado (decisión de diseño, 2026-11-30):** al registrar las planchas, la plataforma calcula el mínimo teórico (área de las piezas ÷ área de la plancha) y el aprovechamiento implícito. Avisa si el optimizado queda por debajo del mínimo o si el aprovechamiento supera el 95 % (valor configurable). Es un aviso y no un bloqueo, porque Planta puede usar retazos. El PDF del resultado de la optimización se adjunta al registro.
- **Los accesorios e insumos también llevan área responsable.** Por ejemplo, pintura y tornillos del metal, bisagras de melamina.
- **Stock:** se lleva por material y color. Cada proyecto se compara contra el stock completo, sin reservar para un proyecto. Mientras no haya descuento automático, Almacén responde por que la cifra esté al día, y la pantalla avisa si la fecha de actualización supera 30 días (valor configurable).
- **Norma aplicable (decisión de diseño, 2026-11-30):** cada proyecto declara qué norma lo rige, con dos opciones: *Norma MINEDU EBR* (RVM 019-2023 y sus actualizaciones) o *Especificación técnica del expediente* (caso típico de un CETPRO, que no es Educación Básica Regular). Diseño la elige al registrar el proyecto, según lo que diga el expediente.
- **Checklist de norma:** se guarda como datos, con identificadores estables, para que cada revisión registre qué puntos se marcaron. Depende de la norma aplicable y **guarda la versión de la norma** usada. Si el proyecto se rige por la especificación del expediente, el checklist se arma con sus puntos. Diseño lo edita desde una pantalla simple.
- **Revisiones:** cada ítem guarda su número de revisión y la marca de tiempo de cada cambio de estado. Eso mide el tiempo de revisión sin trabajo extra (criterio de éxito 5).
- **Un PDF puede servir a varios ítems.** El ítem guarda el archivo y el número de página donde está su plano.
- **El proyecto nace de la Orden de Pedido (OP) de Estilo Oficina** (hallazgo de la OP real Z0100-164): número de OP, cliente, proyecto, fecha de inicio y fecha de despacho. Cada línea de la OP es un ítem con su plano adjunto y su código de modelo.
- **Color y acabado son del ítem, no del modelo** (hallazgo de la Ficha de colores de esa OP): color de melamina, canto, color del metal, color de asientos y de regatones. Importan porque las planchas se optimizan por material y color.
- **Origen de cada pieza (confirmado por el dueño del proyecto, 2026-11-30):** propia (melamina o metal) o **de terceros**. En la OP Z0100-164: de las sillas, Estilo Oficina fabrica las bases de metal y manda a fabricar a terceros el asiento y el respaldar; el taburete y las bancas de madera se mandan a fabricar completos a terceros. **Planta gestiona los pedidos a terceros.** Un ítem con piezas de terceros no está completo hasta que lleguen, así que esos plazos cuentan en la entrega.

## 8. Pantallas del piloto

Se priorizan las que atacan la revisión.

1. **Biblioteca de modelos:** lista con filtros por nivel y categoría. Alta y edición de modelo y versión, con su plano y despiece.
2. **Proyecto, lista de ítems:** estado de cada ítem y cuántos faltan por aprobar.
3. **Ficha del ítem (pantalla dividida), el corazón del piloto:** a la izquierda el plano o PDF con zoom; a la derecha el despiece de una unidad y del total del lote, el checklist de norma firmado por Diseño y el historial de observaciones. Acciones: observar, aprobar, liberar.
4. **Requerimiento de materiales:** tabla por proyecto con necesidad, stock y faltante, en rojo lo que falta. Botón "compartir por WhatsApp" que abre un enlace `wa.me` con el resumen.
5. **Resumen del proyecto** (actualizado 2026-12-01 por decisión del dueño): tarjetas "ítems aprobados de total", "faltantes de materiales", **"avance de fabricación"** (% general) y **"entrega"** (fecha comprometida, días restantes y horas restantes estimadas solo con los datos cargados). Ver la sección 7b.
6. **Trabajo por área** (mi decisión): lista de ítems liberados filtrada por melamina o metal, con las piezas y accesorios de esa área y sus cantidades totales. Es lo que Adolfo y Osmary usan para confirmar la asignación. **Planta marca aquí el avance** (ver 7b).
7. **Checklist de norma:** edición simple, por nivel, para Diseño.
8. **Listado de piezas a cortar** (decisión de diseño, 2026-11-30): por proyecto, material y color, con la cantidad ya multiplicada por la de cada ítem y agrupando piezas iguales. Se descarga en CSV. Reproduce el listado que Planta llena a mano (cantidad, largo, ancho, veta, cantos, ranuras). Adolfo teclea hoy las piezas en SketchCut PRO (confirmado), así que el CSV le sirve de lista de referencia. Solo se ajusta a una plantilla de importación de SketchCut si él lo pide. El formato en papel que Planta usa no es de Estilo Oficina: se reproduce su contenido, no su diseño.

**Carga de ítems** (mi decisión): a mano en el piloto. Si el proyecto piloto supera unos 30 ítems, se agrega importación desde CSV.

### Roles y permisos (mi propuesta)

Todos los usuarios con sesión pueden **ver** todo. Para editar:

| Acción | Ventas | Diseño | Coordinación | Planta | Almacén | Gerencia |
|---|---|---|---|---|---|---|
| Crear proyecto y cargar ítems | sí | sí | no | no | no | sí |
| Editar biblioteca de modelos y checklist | no | sí | no | no | no | no |
| Revisar, observar y aprobar técnico | no | sí | no | no | no | no |
| Liberar a producción o quitar la liberación | no | no | sí | no | no | sí (excepción) |
| Editar materiales y stock | no | no | no | no | sí | no |
| Registrar requerimiento optimizado | no | no | no | sí | no | no |

**Cuentas:** solo por invitación, con correo y contraseña (Better Auth). Un administrador designado crea las cuentas.

## 9. Stack técnico

Elegido por el dueño del proyecto, con los ajustes marcados.

- **Runtime y gestor de paquetes:** Bun en desarrollo.
- **Frontend:** React, Vite, Tailwind CSS y shadcn/ui, como PWA responsiva.
- **API:** Hono y Zod (validación).
- **Base de datos:** Drizzle ORM sobre libSQL. **Mismo driver en desarrollo y producción** (Turso en la nube; archivo local compatible en desarrollo), para que lo probado sea lo que corre.
- **Archivos:** carpeta local en desarrollo; Vercel Blob o Cloudflare R2 en producción.
- **Autenticación y roles:** Better Auth, con un conjunto mínimo de roles en el piloto.
- **Notificaciones:** enlaces `wa.me` en el piloto.
- **Alojamiento:** Vercel (ver sección 5).

## 10. Criterios de éxito del piloto

El piloto trabaja con **un proyecto real y unos 5 modelos** de los que más se repitan. Se considera exitoso si:
1. Diseño revisa y aprueba los ítems del proyecto real dentro de la plataforma, sin imprimirlos.
2. La lista de **accesorios** que calcula la plataforma coincide con lo que Almacén entrega para ese proyecto, y la **estimación** de tableros y tubos queda dentro de un margen que Planta acepte frente a lo optimizado.
3. Adolfo y Osmary confirman que la asignación melamina y metal derivada del despiece es correcta.
4. Una observación hecha por Diseño queda registrada, se corrige el archivo y se vuelve a revisar sin perder el historial.
5. El tiempo de revisión por ítem, medido en este proyecto, es menor que el tiempo habitual. **Hoy no hay medición de referencia; hay que tomarla antes de empezar.**

## 7b. Avance de fabricación, imágenes y entrega (decidido por el dueño, 2026-12-01)

El dueño pidió ver, para un proyecto en fabricación: qué muebles lo componen y en qué cantidad, qué se hace en melamina y qué en metal, cuánto falta, **si hay materiales y accesorios para fabricarlo** y el avance general y por ítem. Se adelanta al piloto en versión simple:

- **Avance simple por ítem y área.** Cada ítem aprobado o liberado tiene un estado por cada área que interviene (melamina, metal y, si lleva piezas de terceros, terceros): **Pendiente, En proceso, Terminado** (en terceros: Pendiente, En proceso = pedido hecho, Terminado = recibido). Planta y Coordinación lo marcan. El avance del ítem es el promedio de sus áreas (Pendiente 0, En proceso 0,5, Terminado 1). El avance general del proyecto es el promedio de los ítems **ponderado por cantidad**, porque aún no hay tiempos medidos. Un ítem por revisar u observado no cuenta y se avisa. Las etapas detalladas (corte, armado, pintura…) quedan para la fase 2.
- **Qué falta por ítem.** Para cada ítem, los materiales y accesorios que necesita con su faltante contra el stock ("Sin dato" si no hay registro, "Desactualizado" si pasó la vigencia). Los accesorios salen del mismo stock por material y color.
- **Entrega y tiempo.** El proyecto guarda una **fecha de entrega comprometida** (manual). Planta puede cargar **horas estimadas** por ítem y área cuando las tenga. La plataforma suma solo lo que tiene dato, muestra "Sin estimar" para el resto, y nunca presenta una cifra como exacta. No hay cálculo por capacidad (fase 2).
- **Imágenes.** Cada **modelo** tiene una foto referencial (la sube Diseño). Cada **material o accesorio** tiene su foto (la sube Almacén). Se muestran en la ficha del ítem, en el trabajo por área y en la lista de faltantes. Además, se pueden subir **planos o documentos en PDF o imagen** a la versión del modelo y al ítem (ya previsto en la sección de archivos).

## 11. Fase 2 y posteriores

Orden sugerido, a decidir con lo que enseñe el piloto:
1. Tablero de planta con etapas detalladas por estación, actualizado desde celular o tablet (el avance simple por área ya está en el piloto).
2. Tiempos estándar medidos y fecha de entrega calculada por capacidad (la fecha manual y las horas opcionales ya están en el piloto).
3. Stock en vivo con descuento automático.
4. Lectura de planos con IA (Gemini u otro) para **pre-llenar** el despiece, siempre con confirmación humana.
5. Notificaciones automáticas por WhatsApp Business.
6. Verificador de normas con las resoluciones cargadas como datos.
7. Integración con el programa de optimización de cortes.

## 12. Riesgos

- **El dato es el riesgo, no el software.** Si el despiece de un modelo se carga mal, todo lo calculado sale mal. Mitigación: Diseño valida cada versión antes de usarla y Planta contrasta los primeros cálculos con el manual.
- **Resolución normativa mal interpretada.** La plataforma registra que Diseño validó; no certifica el cumplimiento. La responsabilidad de la norma sigue en Diseño.
- **Privacidad.** Los PDF y planos son de clientes. Acceso con inicio de sesión y almacenamiento no público. Si se usa IA externa, revisar los términos de la capa gratuita antes de enviar documentos.
- **Mantenimiento.** Un sistema del que depende producción no puede quedar huérfano. Hay que nombrar a quien lo cuida.
- **Adopción.** Si Diseño o Planta no lo usan, vuelve el papel. Por eso el piloto parte del paso donde más duele y mide el tiempo de revisión.
- **Coherencia entre herramientas de IA.** Si varias herramientas escriben código, el esquema de base de datos y este documento son la fuente común.

## 13. Decisiones que quedan al dueño del proyecto

1. ~~**Despliegue**~~ **Resuelto (2026-11-30):** Vercel con Turso.
2. ~~**Quién libera a producción**~~ **Resuelto (2026-11-30):** Coordinación (Wagner), con el paso en espera hasta tener todo armado.
3. **Proyecto y modelos del piloto:** cuál proyecto real y cuáles ~5 modelos.
4. **Resolución y checklist de norma:** qué resolución del MINEDU rige y qué puntos incluye el checklist por nivel. Lo aporta Diseño.
5. **Quién carga la biblioteca** y quién valida cada versión.
6. **Quién mantiene el sistema** después del piloto.
7. **Estructura real de un modelo.** La sección 7 supone una lista plana y un ítem igual a un modelo. Hay que confirmarlo con el despiece de 2 modelos piloto. Si hay subensambles, kits o variantes dentro de un mismo modelo, cambia el esquema.
8. ~~**Cómo cuenta Planta el consumo**~~ **Resuelto (2026-11-30):** Planta (Adolfo) optimiza las planchas y registra el requerimiento optimizado; Almacén entrega los accesorios. Falta ver una **salida real de la optimización** (qué programa, qué formato) para decidir cómo se registra.
9. **Lista inicial de materiales y accesorios:** la entrega Almacén. Falta el formato (hoja de cálculo), las unidades de compra y de consumo, y la merma de la estimación. Se importa por CSV.
10. **Qué norma rige la OP de ejemplo.** El diseño ya lo resuelve con la *norma aplicable* por proyecto (sección 7). Falta que Diseño lea la memoria descriptiva y las especificaciones técnicas del expediente del CETPRO Guadalupe y diga si citan la RVM 019-2023 o traen medidas propias. También falta la versión vigente de la norma, si existe una actualización posterior.
11. ~~**Ítems de terceros**~~ **Resuelto (2026-11-30):** ver "Origen de cada pieza" en la sección 7. Queda para la fase 2 el seguimiento de pedidos a terceros (proveedor, cantidad, fecha prometida, recibido).
12. **Uso de la OP Z0100-164:** su fecha de despacho es el 2/12/2026, por lo que sirve como dato de prueba del piloto y no como control en vivo.
13. ~~**Formato de carga de SketchCut PRO**~~ **Resuelto (2026-11-30):** Adolfo teclea las piezas. No hay importación.
14. **Cálculo del metal:** cómo se calculan hoy las barras de tubo. El dato exacto aún no se tiene, pero se puede conseguir. Mientras tanto, Planta registra a mano las barras como requerimiento optimizado.
15. ~~**Stock por color**~~ **Resuelto (2026-11-30):** Almacén cuenta por planchas y color; el diseño lleva el stock por material y color.
16. ~~**Espesor del tablero**~~ **Resuelto (2026-11-30):** generalmente 18 mm; también 25 y 36 mm. El espesor es parte del material.

## 14. Lo que queda al criterio del constructor

- Estructura del repositorio y nombres exactos de tablas, campos y rutas.
- Detalles de interfaz dentro de lo descrito en la sección 8.
- Estrategia de pruebas y de migraciones.
- Cómo calcular y mostrar la merma por defecto de cada tipo de material, mientras Planta no aporte valores.
- Mecanismo exacto de almacenamiento y de visualización de PDF y fotos.

## 15. Lo construido después del diseño original (actualizado 2026-12-04)

Todo esto está construido y probado (609 pruebas). Se agregó por pedido del dueño del proyecto o por lo que enseñó la OP real Z0100-164. Nada de lo de abajo cambia las reglas de las secciones 1 a 14, salvo donde se indica «cambia».

### 15.1 Importar la OP y fichas por ítem
- **Importar la Orden de Pedido en PDF** crea el proyecto y todos sus ítems con un clic. El PDF se lee en el navegador por la posición del texto, **sin IA y sin costo**. Esto sustituye a la carga manual de ítems que preveía la sección 8.
- **Ficha técnica por ítem:** cada página de ficha de la OP se guarda como imagen y es la ficha y la foto del ítem en las listas. Solo se asigna si el número de fichas coincide con el de ítems; si no, no se asigna nada. Para proyectos ya importados existe «Cargar fichas desde la OP».
- **Emparejamiento de modelos:** al importar, cada ítem se sugiere con el modelo de la biblioteca que más se parece (palabras y medidas). Prefiere no emparejar a emparejar mal. Solo se enlaza una versión **validada**; si el modelo existe pero no está validado, se avisa.
- **Coherencia de tipo de mueble:** un anaquel no se aprueba ni se **libera** con el modelo de una mesa. Se rechaza con un aviso y la lista no muestra la foto del modelo ajeno.
- **Foto o ficha a mano:** en el ítem y en las demás pantallas de carga hay «Tomar foto» (cámara del celular) además de elegir un archivo.

### 15.2 Biblioteca de modelos
- **Clonar modelo:** copia el despiece y los accesorios de un modelo a uno nuevo en borrador, para familias que solo cambian de medida. El BOM paramétrico queda en espera hasta ver si el clonado se repite (ver 15.7).
- **Los 13 modelos de la OP Z0100-164:** 6 base y 7 de familias (anaquel, librero, mesas M-A1 y M-A2, banca redonda, estantería y estante). Todos en **borrador** con fuente «propuesta IA»: solo llevan lo que la ficha dice con certeza y cada versión anota sus pendientes. `bun run biblioteca` los carga y se puede repetir sin duplicar. Los códigos ANAQ-MET-800, ESTANT-MET-1500 y BANCA-RED-300 son provisionales: la ficha no da código.

### 15.3 Producción y entrega
- **Avance por unidades y por estación** de planta dentro de cada área, en lugar del estado simple de la sección 7b (**cambia**: la 7b describía el avance por área en tres estados).
- **Etiquetas por pieza con código QR.**
- **Despacho y entrega:** registro de despachos por ítem; el proyecto está entregado solo si salió todo.
- **Panel de pendientes por rol:** qué le toca hacer a cada rol.
- **Stock comprometido entre proyectos y lista de compras** (**cambia**: la sección 7 comparaba cada proyecto contra el stock completo sin reservar).
- **Requerimiento por mueble** y tipo de mueble visibles en la lista de ítems.

### 15.4 Cuentas y acceso
- **Administrador** que crea las cuentas, y restablecimiento de claves por script.
- **Archivar proyectos** sin borrarlos.
- **Acceso abierto de solo lectura (cambia, ver riesgo):** por defecto, quien llega a la dirección puede **mirar** proyectos, planos y fotos sin iniciar sesión; no puede cambiar nada. La sección 4 exigía inicio de sesión para acceder. Se cierra con `ACCESO_ABIERTO=false`. **Antes de cargar datos reales de clientes hay que ponerlo en `false`.**

### 15.5 Despliegue (cambia)
Hay dos caminos, el mismo código:
- **A. Vercel + Turso + Blob** (capa gratuita), el confirmado en la sección 5. **Riesgo de licencia:** el plan Hobby de Vercel es solo para uso personal y no comercial; para uso de la empresa corresponde Vercel Pro.
- **B. Servidor propio en una Mac de la oficina:** `bun run servidor`, base de datos en archivo, archivos en disco, respaldo diario (`bun run respaldo`) y arranque automático con launchd (`bun run instalar-servicio`). Guía en `docs/servidor-propio.md`. Verificado en Linux de punta a punta; **el arranque automático no se ha probado en una Mac real**. No cubre el acceso fuera de la oficina.

### 15.6 Método de trabajo
- Cada parte se construye con la prueba primero, se cierra con una revisión de Codex (`docs/superpowers/review-prompt.md`) y las pautas de `AGENTS.md` (supuestos explícitos, cambios mínimos, metas verificables).

### 15.7 Decisiones y pendientes que siguen abiertos
- **Validar los 13 modelos** (Diseño) y registrar stock de materiales, incluidos los 2 nuevos: esquinero metálico y perno con tuerca unicromado (Almacén). Lista de faltantes en `datos/faltantes-por-modelo.csv`.
- **Resultados que dan por cumplido el piloto:** `docs/piloto/resultados-del-piloto.md`.
- **Despliegue definitivo:** Vercel Pro o Mac, a decidir antes de datos reales; es la decisión 17 de la lista, que se suma a las de la sección 13.
- **BOM paramétrico:** solo si, con los 13 modelos cargados, el clonado se repite para cambios de medida.
- **Optimización de cortes** (fase 2, punto 7): en espera de modelos validados.
- **Aceptación (Tarea 18):** pendiente; los criterios del spec se miden con `resultados-del-piloto.md`.

