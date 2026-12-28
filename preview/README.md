# Estilo Oficina · Operaciones V10.1 · evaluación en Vercel Preview

No promover ni fusionar la configuración de esta rama. La instalación y el servidor solo admiten el entorno Preview de la rama codex/almacen-v8-preview. El paquete original api/index.mjs solo se sustituye en la compilación temporal. El modo local conserva los ejemplos y el inventario del navegador sin enviar sus datos a la API. Las rutas de la API oficial permanecen bloqueadas.

## V10.1 · experiencia por puesto

En Inicio, seleccionar Vista de inicio según los permisos disponibles. Consultar los [recorridos y criterios del piloto](V10.1.md). V10.1 toma una instantánea de V10.0 al instalarse por primera vez. Registrar los ensayos en una sola versión.

## V10.0 · piloto supervisado

Acceder con Administración y abrir Inicio → Control del piloto. Consultar la [guía del piloto y plan de reversión](PILOTO-V100.md). La réplica toma la V9.9 una sola vez. Evitar capturas paralelas en ambas versiones.

## V9.9 · 21 de diciembre de 2026

Consultar [auditoría y reversión](AUDITORIA-V99.md). Gerencia incorpora Rentabilidad para administradores y el calendario Gantt. La campana permite configurar avisos del equipo. La versión toma una copia inicial de la V9.8 en tablas propias del entorno de pruebas. Evitar operar simultáneamente en ambas versiones.

## Preparación de pruebas

Usar exclusivamente variables sensibles de Preview limitadas a esta rama. Nunca reutilizar secretos oficiales ni incluirlos en Git.

- Usar exclusivamente eo-v81-pruebas en la región aws-sa-east-1. Aplicar preview/server/schema.sql allí y asignar V81_TURSO_URL y V81_TURSO_TOKEN. El token debe limitarse a esa base.
- Asignar V81_BLOB_TOKEN del almacén privado eo-almacen-v81-pruebas. No conectar el almacén a producción. Por archivo se admiten 4 MB y por inventario 1,5 MB.
- Asignar V81_SERPER_KEY con cuota de prueba. Solo se consulta al pulsar Buscar. Solo se admiten miniaturas de Google. Al guardar se copia la miniatura elegida al Blob privado y se registra la fuente. Las consultas iguales se reutilizan cinco minutos en la pestaña.
- Definir V81_USERS como arreglo JSON de objetos con id, role y hash. Cada persona genera una clave aleatoria de 32 bytes en hexadecimal y conserva la clave en un gestor de contraseñas. El administrador recibe solo el SHA-256 hexadecimal del texto de la clave. Los roles admin y editor pueden enviar la copia compartida completa. El editor utiliza las acciones de Almacén en pantalla. El rol consulta puede leer el conjunto completo y los adjuntos, sin grabar. No habilitar usuarios que requieran restricciones por campo. Retirar el hash y volver a desplegar para revocar acceso al nuevo despliegue. Cerrar también las vistas anteriores.
- Volver a desplegar en Preview. En Equipo comprobar la configuración e ingresar con la clave individual. No distribuir enlaces sin protección. Cerrar sesión al terminar. El acceso local a los ejemplos no equivale a identificarse en el equipo.

## Validación

Instalar con bun install --frozen-lockfile. Probar con bun test preview src/domain/semaforo-stock.test.ts. Compilar con bunx vite build --config preview/vite.config.ts. El instalador preview/prepare.mjs está reservado para la compilación remota.

El inventario compartido empieza vacío, separado del local. Importar el Excel desde una sesión de equipo. Se consulta la revisión cada 12 segundos. Si hay conflicto, descargar los cambios pendientes y revisar antes de recuperar la copia remota. No hay fusión automática. Los adjuntos se guardan aparte. La prueba no incluye migración de datos reales, permisos granulares de producción ni restauración integral. Se requiere otra revisión antes de una integración oficial.

## Comprobaciones de la V8.2

La versión conserva la tabla, los adjuntos y las variables V81 de la rama. No hace falta volver a cargar un libro ya sincronizado. Un dominio de despliegue nuevo requiere iniciar sesión de nuevo con la clave privada individual. El estado del navegador anterior permanece separado.

La importación de Excel requiere una sesión compartida. En Excel, el informe conserva los avisos originales. Las revisiones abiertas se calculan sobre el estado actual de todas las cargas activas. Cada medida retenida cuenta una vez aunque represente varias piezas. Cada herramienta con conteo en disputa cuenta hasta su confirmación. Las filas sin cantidad se comparan por nombre normalizado con conteos posteriores. Las fechas antiguas (más de 90 días al importar) o ausentes son informativas.

La confirmación de guardado depende de la revisión devuelta por el servidor. Los adjuntos se suben antes de guardar el inventario. Ante un conflicto, descargar la copia de trabajo antes de recuperar la del equipo. La reversión de saldos no elimina archivos ni revierte conteos manuales independientes.

## Validación de V8.3

- La bandeja Fotos admite hasta 10 fichas por operación desde la interfaz. Se envían a Serper los nombres mostrados en la confirmación, de forma secuencial. Detener evita la siguiente consulta. El límite por selección no es un límite de gasto mensual.
- La elección queda en memoria hasta guardar. Una foto reutilizada conserva su archivo y vuelve a estado Referencial. Guardar no verifica la correspondencia. Verificar requiere revisar las medidas y confirmar la selección. Los adjuntos se preparan antes del guardado y un fallo puede dejar archivos sin vincular.
- Comparar cargas contrasta cantidades de los archivos por nombre y color, con las unidades equivalentes normalizadas. No suma filas ausentes ni aplica cambios. Es independiente de la conciliación del saldo y de las entradas posteriores al conteo. Las medidas dudosas repetidas siguen pendientes sin duplicarse cuando el desglose coincide exactamente.
- Trasladar cambia la ubicación de la ficha completa. La distribución entre varios racks queda fuera de esta versión. Los movimientos de tubos y perfiles lineales siguen en Piezas y retazos.
- El historial registra datos del usuario de la sesión en la copia compartida. No es un registro inmutable. La consola de Excel agrupa las revisiones y los cambios recientes de herramientas, fotos y ubicaciones.

## Operación diaria de V8.4

Desde Inventario, abrir Kardex, Reservas, Conteo físico, Ubicaciones o Etiquetas. Los nuevos datos se añaden a la copia del equipo V81. No se requiere importar de nuevo. Completar las sincronizaciones y cerrar las pestañas de versiones anteriores antes de operar.

- Kardex muestra el historial físico disponible, reservas y traslados. Los filtros de fecha usan la hora de registro en Lima. Los conteos no se suman como entradas y salidas. Los saldos iniciales se muestran sin inventar un saldo previo. La exportación CSV incluye todas las filas filtradas.
- Reservar desde una ficha con la OP obligatoria y el proyecto opcional. Son referencias escritas por el equipo. Los proyectos no se sincronizan con Producción. Para entregar, liberar o devolver, abrir Reservas. Las devoluciones vinculadas se registran en Con entregas. El historial previo no permite reconstruir automáticamente devoluciones de reservas cerradas en versiones anteriores.
- Los tubos y perfiles se entregan y devuelven por pieza completa. Registrar los sobrantes cortados en Piezas y retazos. Los traslados cambian la ubicación de la ficha completa.
- Conteo físico conserva en memoria las filas editadas al filtrar. Al salir de la página se pierden los borradores. Los blancos se excluyen y el cero se registra. Confirmar las diferencias y comprobar la sincronización antes de salir.
- Etiquetas imprime hasta 24 fichas seleccionadas con QR. Code 39 se añade a códigos compatibles de hasta 14 caracteres. Verificar legibilidad física antes de imprimir en serie. Herramientas admite fecha prevista y filtro de asignaciones vencidas.
- Se mantiene el límite de 1,5 MB de la copia completa. El historial no es inmutable. Para producción se requiere almacenamiento transaccional por operación y controles en servidor.

## Compras V8.5

En la sesión de prueba, abrir Compras → Nueva solicitud o Almacén → Reposición. Las cantidades sugeridas descuentan reservas del saldo libre y pedidos abiertos del faltante. Proyecto y OP son referencias de texto. Una solicitud puede tener varias líneas y etapas simultáneas. El avance de varias líneas es el promedio de sus porcentajes recibidos.

1. Administración registra proveedores y cotizaciones. Comparar costo con IGV, disponibilidad y plazo. Proponer una cantidad y aprobar o rechazar indicando el motivo. En esta prueba el mismo administrador puede proponer y aprobar.
2. Cada aprobación genera una orden interna imprimible por línea y oferta. La aprobación no incrementa stock. No se envían pedidos a proveedores ni se realizan pagos bancarios.
3. Almacén o Administración registra entregas desde el pedido o Recepciones. Ingresar cada guía una vez por orden. Para tubos y perfiles en metros, indicar piezas y largo en mm. Verificar el movimiento en el Kardex del material. Para corregir, anular una recepción mientras el saldo y el desglose lo permitan.
4. Registrar pagos y comprobantes en la orden. Revisar Resumen. Las sesiones comparten el documento de prueba de V8.4, con control de revisión. Cerrar las pestañas anteriores una vez sincronizadas. No hace falta volver a importar el Excel.

Los roles de la interfaz no garantizan confidencialidad por campo en el documento compartido. Antes de pasar a producción separar permisos y validaciones en el servidor por operación, exigir doble aprobación si corresponde y validar contra el sistema oficial.

## Preparación de materiales V8.6

Abrir Producción → Nueva orden con el rol de administración o edición. Usar un código de OP único. Los pedidos y reservas anteriores que tengan el mismo código se vinculan aunque su proyecto esté escrito de otra forma. Revisar referencias antes de guardar. Las cantidades son totales del lote y quedan fijas al crear la OP. El porcentaje es el promedio de cobertura por línea, contando reservas y entregas netas.

- Reservar aparta saldo. Entregar descuenta existencias. Liberar y devolver recalculan la necesidad. Cerrar preparación indica que se entregaron los materiales. No certifica la fabricación.
- Solicitar faltantes crea un pedido interno por el saldo descubierto, descontando solo pedidos de esa OP. Tras una recepción volver a la OP y reservar el nuevo saldo. Los ingresos quedan libres hasta confirmar la reserva.
- Tubos y perfiles admiten un largo por material y color en cada OP. Se eligen piezas completas de menor a mayor, con espesor configurable entre cortes. Se proponen barras completas si el material tiene largo estándar. Para otros largos revisar la oferta con el proveedor. Los pedidos en metros esperan recepción antes de volver a solicitar. Es una sugerencia de aprovechamiento, sin optimización global ni corte físico automático.
- Para melamina se cuentan planchas. Las medidas opcionales filtran sobrantes del mismo color sin rotación en Piezas y retazos. Confirmar manualmente cada corte. No se deducen planchas por equivalencias de área.
- Las OP se crean en Preview. No se importan órdenes del sistema oficial. Los avisos de sincronización y límites de tamaño de la V8.5 se mantienen.

## Productos y fichas técnicas V8.7

En Productos → Nuevo producto, Administración y Edición pueden guardar una ficha en borrador con código único, modelo, familia, ancho × fondo × alto en mm, acabado, instrucciones, foto y PDF. Los adjuntos son opcionales, hasta 4 MB por archivo. La ficha se puede imprimir. El dibujo sin foto representa únicamente el volumen exterior.

1. Para la lista de materiales (BOM) elegir variantes con conteo en Almacén, incluso si es cero. Registrar el consumo total del lote base. El cálculo multiplica el consumo por las unidades a fabricar, divide entre el lote base y aplica la merma adicional. Redondea al final hacia arriba a unidades enteras o cuatro decimales. Para melamina, una plancha para cuatro productos se configura como lote base 4 y consumo 1. La merma no sustituye al espesor del disco.
2. Administración publica una revisión fija. Un nuevo borrador mantiene vigente la anterior. Las revisiones históricas se pueden consultar, imprimir y simular. Solo la vigente permite crear órdenes. No se carga un catálogo ficticio ni se extraen consumos del PDF.
3. Simular compara el lote con existencias libres y piezas disponibles sin modificar saldos. Crear OP desde ficha guarda la referencia y las cantidades. Usar un código nuevo si no se desea asociar movimientos previos. Desde Producción confirmar las reservas y solicitar faltantes. La compra se enlaza a la OP y esta a la revisión.
4. La BOM es de un nivel. Se mantienen las reglas de la V8.6 para retazos y largos, incluido el máximo de 500 cortes por material y color en cada orden. Para lotes mayores dividir las OP. La información forma parte del estado de Preview y mantiene los límites del documento compartido.

## Ingeniería y costeo V8.8

- En Nuevo producto o Editar borrador, adjuntar PDF y pulsar Analizar PDF. El navegador busca texto seleccionable en las primeras 30 páginas y hasta 30 000 fragmentos. El archivo se guarda al guardar el borrador. La lectura sugiere medidas rotuladas con unidad explícita y nombres completos de materiales del catálogo con conteo. Cada incorporación requiere confirmación. Verificar color, base y cantidad. Sin OCR, reconocimiento geométrico ni aprobación de planos.
- En una línea de melamina por plancha, añadir despiece. Indicar dimensiones útiles, disco y piezas por lote base. La distribución es una propuesta de cortes rectos sin rotación, de mayor a menor área. Hasta 2 000 piezas por material simulado. La BOM toma el mayor valor entre el consumo declarado y las planchas del cálculo, aplicando la merma una vez sobre cada alternativa. En tubos y perfiles sigue vigente un largo por variante, con sugerencia de barras cuando hay medida comercial. Validar los sobrantes en taller.
- En la ficha, usar Despiece y Costeo. El costeo administrativo estima el consumo total sin descontar stock. Usa la última compra aprobada o la última cotización válida por material y color, en soles sin IGV. Confirmar precios y vigencia. Para una barra sin medida comercial se usa la longitud mínima continua. Si falta un precio se requiere completar el valor manual. Registrar horas y tarifas, indirectos sobre materiales más mano de obra y máquinas, otros costos fijos del lote, y margen objetivo sobre ventas. Confirmar con cero los rubros que no apliquen.
- El costo es una estimación, sujeta a revisión del usuario. Se guarda en la revisión publicada con los valores de ese momento. El servidor protege la adición administrativa y el historial. La interfaz oculta el panel a otros roles, pero los datos están en el documento compartido de Preview. Usar datos de prueba hasta separar el acceso por campo. Sin cambios en producción.

## Planificación y control de planta V8.9

1. Abrir Planta → Programar OP o entrar desde una orden en Producción. Seleccionar fecha, estación, responsable, máquina opcional, inicio, duración y meta de esa operación. Las estaciones son independientes y pueden trabajar en paralelo. El sistema no infiere dependencias ni suma las piezas de distintas estaciones como producto terminado.
2. El calendario usa hora de Lima. Cada recurso se identifica por nombre o código. Usar identificadores distintos para personas homónimas o máquinas iguales. El valor de referencia es 480 minutos diarios por recurso. Ajustar por día en Capacidad. Los solapamientos del mismo recurso se rechazan. Superar los minutos disponibles genera un aviso, incluso al programar sobre un día con capacidad cero.
3. Administración programa, reprograma o anula antes de iniciar y registra costos. Administración y Edición pueden iniciar, bloquear, reanudar y registrar partes. Si hay entregas pendientes se pide un motivo para comenzar. Los avances no descuentan stock adicional. El despacho se registra desde Almacén.
4. Imprimir o descargar el QR. Usar Escanear QR en la sesión de prueba con cámara, imagen o código. El QR identifica la operación y no contiene credenciales. Registrar únicamente unidades nuevas y minutos efectivos desde el último parte. La operación se cierra al alcanzar su meta. Los registros se conservan en Historial.
5. Tiempos y costos suma los minutos por operación, incluyendo tareas paralelas. Para valorar el costo real se ingresan materiales y otros costos totales, más tarifas promedio para los minutos de personal y máquina. Se compara con la última estimación de la misma revisión y cantidad. Si no existe, el estimado queda pendiente. Los costos se guardan en el documento de prueba compartido. El panel financiero se muestra a Administración.
6. Alertas muestra sobrecarga de la semana, incidencias de turnos abiertos y OP sin programar con entrega vencida o prevista para hoy. Son avisos dentro de la aplicación. La agenda de escritorio incluye una vista horaria y el celular presenta tarjetas por turno.

## V9.0 · Consolidación de la experiencia de prueba

- Entrar por #/equipo y abrir Inicio. En escritorio usar la barra lateral o Ctrl/⌘ K. En el celular usar la barra inferior y el menú superior. El buscador local enlaza materiales, fichas, OP y pedidos.
- Inicio calcula la cobertura y los pendientes sobre la revisión cargada. Una OP sale de la bandeja cuando se cierra la preparación y se terminan todos sus turnos vigentes. Sin turnos permanece abierta. La agenda usa hora de Lima.
- Revisión de datos separa las observaciones de importación de los cruces entre módulos. Los hallazgos abren su origen sin ajustar stock. Una ficha sin conteo no equivale a saldo cero.
- Equipo y accesos permite a Administración limitar cuentas editoras existentes. Edición operativa conserva los permisos anteriores. Almacén y preparación excluye el registro de partes de planta. Planta permite iniciar, bloquear, reanudar y registrar avances. Consulta solo lee. Volver a ingresar al cambiar de perfil. No se crean usuarios. Las restricciones de escritura se validan en servidor.
- El servidor excluye los costos guardados de fabricación y los eventos de costo real de las lecturas no administrativas, y los conserva al sincronizar. Los precios de Compras, pagos, datos operativos y adjuntos siguen compartidos. El modo local es independiente. Antes de actualizar, sincronizar y cerrar las pestañas antiguas.
- Comprobación local con bun test preview src/domain/semaforo-stock.test.ts y vite build --config preview/vite.config.ts. Usar datos desechables para probar permisos, carga del Excel, reserva, compra, recepción, entrega y cierre de turno.

### Límites de integración

La base 0dec799 incluye main ced04eb y los cambios de Claude 7326f8b y 0a0cfe1. El cambio se limita a preview/ en codex/almacen-v8-preview. No promover este despliegue a producción. La prueba comparte un documento versionado con control de concurrencia. Para el sistema oficial, adaptar las vistas a las rutas, sesiones, permisos y transacciones de su API, validar la migración con una copia aislada y habilitar por módulo con opción de reversión. Mantener separados datos, claves y archivos.

## V9.1 · Preparación para el despliegue

La rama sigue siendo exclusiva de Preview. No promover la URL, sus secretos ni su API. Las cuentas se aprovisionan desde V81_USERS. Administración puede limitar, suspender y reactivar cuentas operativas en Equipo. Nunca compartir una clave entre operadores. La suspensión se aplica en los servicios V9.1 al volver a consultar o escribir. No revoca copias descargadas ni despliegues antiguos. Ante una baja, retirar también la credencial y cerrar el acceso a los despliegues previos.

El historial de Equipo registra las últimas 250 revisiones confirmadas desde V9.1, con usuario autenticado, hora del servidor, módulos y transiciones de acceso. Comparte el límite de 1,5 MB del documento. Las consultas, los archivos subidos por separado y los intentos fallidos no forman parte de ese registro. En el sistema oficial usar una tabla de auditoría independiente con inserción transaccional y política de retención. La copia del navegador excluye el historial y los adjuntos.

### Ensayo repetible sin conexiones externas

1. Con una cuenta de Administración sincronizada, abrir Revisión de datos, descargar el informe y revisar los pendientes de Excel y los cruces. El informe no contiene una copia restaurable.
2. En Equipo, descargar copia sin adjuntos. Mantenerla en almacenamiento privado fuera del repositorio. Ejecutar `bun preview/rehearse91.ts /ruta/privada/copia.json`. El comando solo trabaja en SQLite en memoria. Verifica identificadores, unidades, tipos, colores y cantidades de las filas proyectadas, y revierte las dos tablas de ensayo. Un pendiente en la propuesta produce salida distinta de cero.
3. La referencia es src/db/schema.ts de main ced04eb. La proyección de melamina usa tablero y mantiene plancha. La alternativa añade perfil, vidrio y acrilico. Antes de migrar, ampliar validadores, formularios y reglas de consumo, validar factores y dimensiones, y conservar la familia original. El ensayo no verifica colisiones con registros oficiales ni crea claves oficiales de stock.

### Condiciones para habilitar módulos en la aplicación oficial

- Preparar un entorno separado con el esquema oficial y una copia autorizada. Inventariar objetos de almacenamiento, respaldar y comprobar restauración completa. Prohibir escrituras en producción durante el ensayo.
- Adaptar las vistas a las sesiones y permisos de la aplicación oficial. Probar con un usuario por área. Almacén verifica conteos y reservas, Compras prueba recepción parcial y pagos, Ingeniería valida ficha y BOM, Producción crea una OP y Planta prueba inicio, bloqueo y cierre. Consulta debe fallar al modificar y Administración debe conservar costos y aprobaciones. Registrar incidencias y conformidad por área.
- Homologar identificadores de usuarios, materiales y archivos antes de modelos, fichas, pedidos y OP. Conciliar piezas y reservas, unidades por color, pagos, recepciones, adjuntos y avances de planta. Resolver omisiones y duplicados sin sustituir faltantes por cero.
- Ejecutar la migración completa dos veces sobre una réplica restaurable y comprobar que no duplica registros. Detener ante cualquier diferencia inexplicada, permiso incorrecto o archivo inaccesible.
- Para una publicación futura autorizada, usar cambios aditivos, una bandera por módulo y un único origen de escritura. Habilitar primero lectura para el grupo piloto. Ante una discrepancia, desactivar la bandera, congelar nuevas escrituras y conciliar las posteriores al respaldo antes de restaurar. La validación de usuarios y la recuperación integral siguen pendientes.

## V9.2 RC · Réplica transaccional

La referencia es main ced04eb y la base de trabajo es e0ec72a. La candidata reutiliza la aplicación Hono, el esquema Drizzle, el dominio y las 18 migraciones del repositorio. No se copian secretos, usuarios ni datos de producción. Las rutas oficiales se llaman dentro del proceso, sin publicar otra API ni enviar solicitudes a producción. No fusionar esta configuración en main.

### Recorrido de aceptación

1. Ingresar con Administración a Equipo y sincronización. Sincronizar tareas pendientes y pulsar Abrir réplica aislada. Se lee una vez el documento de pruebas con sus adjuntos referenciados. No se copia el historial de accesos.
2. Revisar el motor, el recuento por tabla y las observaciones. La copia se mantiene en la pestaña. La validación trabaja en una base nueva en cada solicitud. El servidor no almacena los cambios. Los adjuntos nuevos se guardan en IndexedDB y se eliminan al descartar explícitamente la sesión. Descartar antes de cerrar el navegador. No usar documentos sensibles. No se habilitan búsquedas externas, cambios de acceso ni sincronización de equipo en este modo.
3. Crear una OP, probar reservas y recepción, registrar un avance y volver a Control RC. Comprobar el informe actualizado y descargar el resultado sin la base ni credenciales. Repetir y comparar. Si un ensayo falla, revisar duplicados, unidades y referencias. No se invalida la última versión compartida.
4. Pulsar Descartar y volver al equipo. Verificar que la versión y los saldos originales sean los esperados. No existe acción para promover esta copia.

### Alcance técnico

- El servidor abre libSQL en memoria. Si no se puede cargar el módulo nativo usa SQLite en memoria de Node con adaptación para Drizzle. El diagnóstico público ejecuta una prueba sintética una vez por instancia. El ensayo con datos requiere una sesión administrativa de Preview. La compilación de Vercel ejecuta las pruebas de réplica antes de generar la función.
- Los saldos pasan por PUT de Almacén y se cotejan por material, unidad, color y cantidad. Se consultan las rutas originales de materiales, modelos, proyectos y pedidos. Se comprueban claves foráneas, aislamiento de lectura, reversión y tablas vacías. Las demás operaciones usan proyecciones SQL para contrastar la compatibilidad. La interfaz sigue editando el documento de prueba.
- La tabla temporal rc_detalle conserva y coteja las filas de origen, incluidas las extensiones sin equivalente. Se revierte junto con las tablas de negocio. Este control no convierte los retazos, reservas, historial, herramientas, costos, programación ni adjuntos en entidades oficiales.
- Cada OP se representa como proyecto con un ítem. El cliente y la norma quedan por identificar, las OP manuales usan un lote de referencia y las revisiones permanecen en borrador. Las áreas se infieren solo para el ensayo. Los avances sin correspondencia inequívoca quedan fuera de avance_estacion. No utilizar estas suposiciones para fabricación o liberación técnica.
- Se utiliza un actor de prueba para los enlaces históricos. Better Auth se prueba con una cuenta temporal en memoria. El acceso habitual de Preview conserva sus claves individuales. La migración de identidades, roles y archivos requiere homologación independiente.
- Repetir con bun test y bunx vite build --config preview/vite.config.ts. Validar por separado las operaciones de cada área y el respaldo integral en una réplica persistente antes de autorizar un corte. El informe técnico nunca autoriza producción.

## V9.3 · Piloto persistente

Desde Equipo y sincronización, elegir Abrir piloto persistente. El piloto tiene su propio control de versiones. No replica cambios de regreso a eo_v81. La V9.2 temporal sigue disponible por separado. Salir del piloto conserva las operaciones y cierra su sesión.

- Solo se instala en la rama y la base de pruebas permitidas por settings y allowed. En el primer despliegue, después de los controles locales del build, se verifica que solo existe la tabla anterior, se ejecutan las migraciones oficiales en memoria y se crea la proyección mediante un lote atómico de tablas nuevas. Se detiene si hay colisiones. La versión del documento de origen queda registrada. Los despliegues siguientes no reinician la base.
- La clave individual vigente del equipo acredita la identidad. Better Auth emite una sesión de piloto con cookie HttpOnly, SameSite Strict y Secure. El servidor exige ambos comprobantes y vuelve a verificar las suspensiones y el perfil. No hay registro público. Administración conserva admin, Edición operativa y Almacén usan almacen, Planta usa planta y Consulta usa visor. No se copian contraseñas del sistema oficial.
- Almacén admite conteo y solicitud. Planta puede solicitar. Administración registra además compra, modelo y proyecto. Administración y Almacén reciben contra una compra. Cada mutación pasa por la ruta Hono con sus validaciones y queda en una transacción con la revisión y el historial. Actualizar antes de repetir una acción ante una versión distinta. Las últimas 30 operaciones se muestran en Actividad.
- Los datos complementarios de la V9.2 permanecen para conciliación en eo93_origen. La planificación detallada, BOM avanzada, reservas y retazos no se sincronizan con las escrituras del piloto. Evitar usarlo para comprometer stock real. Las identidades son de prueba y las referencias históricas no acreditan autoría oficial.
- Para volver al flujo anterior, salir del piloto. No borrar ni sobrescribir el documento inicial ni las tablas de V9.3. Antes de cualquier corte real se requiere reconciliar diferencias, probar restauración de datos y adjuntos y obtener conformidad de cada área.

## V9.4 · Área compartida de pruebas

Entrar por #/equipo con la clave de pruebas. La sesión requiere la clave y una cookie HttpOnly de ocho horas. Proyectos, Actividad y los módulos operativos usan la misma versión. Para probar, crear un proyecto, abrir una OP desde su tarjeta y comprobar en otra sesión la OP vinculada tras la sincronización. Los ejemplos locales y el ensayo temporal de V9.2 son independientes.

El instalador necesita la fuente eo_v81 y el piloto V9.3 inicializados. Solo la primera ejecución importa ambos. Conserva la fuente compartida y aplica los ajustes y recepciones identificados en el historial del piloto. Si la versión de origen cambió, los saldos discrepantes se revisan en Revisión de datos. Administración verifica el conteo físico después de actualizar la ficha. Dejar de editar en los enlaces antiguos, que mantienen sus propias copias. Si se vuelve a una URL previa, exportar antes los cambios de V9.4 y conciliar por separado.

El esquema eo94 guarda registros JSON por fila en 20 tablas y metadatos en eo94_control. Cinco vistas exponen stock, revisiones, BOM, partes y líneas de pedido. Cada guardado reemplaza las colecciones modificadas en una transacción con control de versión. Los adjuntos siguen en el Blob privado de prueba. La validación de compatibilidad usa la réplica temporal de las 18 migraciones. Sigue pendiente una migración al esquema definitivo, pruebas con usuarios y un ensayo de restauración antes de cualquier salida oficial.

## V9.5 · Procedimiento de validación y reversión

Este apartado sustituye los flujos de versiones anteriores. Mantener la rama de pruebas separada. La primera instalación lee V9.4 una sola vez y bloquea el alta si su revisión cambió durante el proceso. Las versiones anteriores mantienen sus propios registros. Suspender la edición en sus URL para evitar divergencias.

El prefijo rc95_ identifica una réplica de las 30 tablas de las 18 migraciones del repositorio. Se proyectan los datos operativos en 19 tablas, incluyendo el operador de ensayo. Los identificadores de filas de stock de la réplica se regeneran y no se deben usar como identificadores externos. Las sesiones del equipo siguen usando el servicio de prueba existente. Cada OP corresponde a un proyecto y un ítem en la réplica. Los proyectos sin OP, fichas avanzadas, adjuntos y demás extensiones permanecen en la capa operativa eo95_. Esta capa es la fuente de lectura y sincronización. Las escrituras en ambas capas y la copia de la versión se confirman juntas. El proceso no admite escrituras directas a rc95_.

1. Ejecutar bun test y compilar con bunx vite build --config preview/vite.config.ts. Confirmar la rama, el entorno Preview, el destino de Turso y el almacén privado. Comprobar que el estado rc95 sea verdadero.
2. En Equipo, entrar como administrador. En Revisión de datos, pulsar Verificar copia. Se valida la huella del documento, la recuperación en memoria, los conteos de 19 tablas y las cantidades por material y color. Revisar los avisos, las variantes sin conteo, las reservas, los importes y las diferencias de movimientos. El informe descargable de compatibilidad solo cubre materiales.
3. Probar con personas distintas en Planta, Almacén, Consulta y Administración. Con dos sesiones en la misma revisión, guardar cambios simultáneos. Comprobar que la segunda recibe el conflicto, descargar sus cambios pendientes y conciliarlos con la versión vigente. Ensayar la recepción parcial y final, el consumo de materiales y el cierre de la OP.
4. Antes del corte oficial, completar los tipos adicionales del validador, aprobar los vínculos de usuarios y proyectos, validar estaciones ambiguas y adjuntos, medir tiempos con carga real y comprobar la recuperación desde una copia independiente de Turso y Blob. Las cinco versiones en la misma base cubren el documento y las referencias, no los archivos binarios ni la pérdida del servicio.
5. Ante un fallo, detener la edición, conservar los respaldos de ambas versiones y volver al enlace V9.4 solo tras identificar los cambios posteriores. Reproducir y conciliar esos cambios en una base aislada. No ejecutar borrados, repoblar producción ni promover este despliegue. La salida oficial requiere una publicación independiente y autorización.

## V9.6 · Candidata de operación piloto

Aplicar esta sección en lugar de las instrucciones de las versiones anteriores. Rama de prueba codex/almacen-v8-preview. No promover el despliegue. Los únicos cambios en src amplían los tipos de materiales en Zod y en la declaración TypeScript de la columna de Drizzle. La columna sigue siendo TEXT sin restricción SQL de enumeración. No se requiere alterar esa columna ni modificar las 18 migraciones originales.

La instalación importa la revisión de V9.5 una vez. El prefijo eo96_ identifica la capa operativa, rc96_ las 30 tablas del modelo oficial y ext96_ las 15 tablas adicionales de la candidata. Los tres grupos se actualizan en la misma transacción. Los detalles no normalizados se conservan en los registros operativos. El mecanismo de sincronización continúa intercambiando el documento de equipo, con el límite de 1,5 MB. Las sesiones conservan el servicio de identidad de pruebas. No editar las tablas directamente ni introducir operaciones nuevas en V9.5.

### Prueba de aceptación

1. Ingresar por Equipo con cuentas de prueba independientes. En Administración abrir Revisión de datos, verificar la copia y revisar diferencias de saldo, movimientos, reservas y pendientes del Excel. No cerrar diferencias sin conteo físico.
2. Crear un proyecto, vincular una OP a una ficha publicada y reservar materiales. Con Almacén, solicitar los faltantes. Con Administración registrar la compra. Recibir parcialmente y comprobar el stock antes de completar la recepción.
3. En Planta registrar inicio, bloqueo, reanudación y parte. Verificar el costo como administrador. Confirmar que Consulta no puede editar y que Planta no puede modificar saldos.
4. Repetir el guardado desde dos cuentas sobre la misma versión. Descargar los cambios pendientes si aparece un conflicto. Verificar la revisión actual antes de conciliar.
5. Ejecutar Verificar copia y Crear respaldo. Conservar la referencia en el registro interno de aceptación. Los respaldos de Blob incluyen los archivos identificados mediante UUID y el documento de trabajo. La cuenta privada de pruebas contiene originales y copias. Las cinco versiones SQL rotan por separado. Los respaldos completos se generan al desplegar y a petición del administrador. Las copias en Blob no se eliminan automáticamente.

### Recuperación y criterios de parada

El instalador verifica la huella de cada archivo y reconstruye datos y adjuntos en memoria mediante restore96.ts. El ensayo no restaura credenciales ni sesiones. No aceptar el piloto ante diferencias sin explicar, fallos de integridad, permisos incorrectos o pérdida de adjuntos. Detener las escrituras y conservar ambas revisiones antes de volver a V9.5. Los cambios posteriores al corte deben conciliarse. Para producción aún se necesita una copia independiente del proveedor, la aceptación de los responsables y una publicación separada.

## V9.7 · Operación diaria y cambio de versión

La rama codex/almacen-v8-preview se usa exclusivamente en Preview. El instalador necesita la V9.6 inicializada. Lee su revisión al crear eo97_, rc97_ y ext97_ y confirma que la revisión de origen no cambió durante la copia. Una instalación posterior verifica la V9.7 existente. El respaldo privado usa el formato del piloto anterior y se restaura en memoria. La autenticación, el contenedor privado y la instancia de Turso siguen siendo los del equipo de pruebas. No se conectan recursos oficiales.

### Uso por área

- Administración revisa Equipo y accesos. Solo se admiten cuentas de prueba ya habilitadas. Suspender una cuenta o restringir su perfil desde Equipo libera las responsabilidades incompatibles.
- En Seguimiento, abrir Sin responsable y pulsar Asignar responsables. Compras y Planificación requieren Administración para las aprobaciones y la programación. Almacén y Planta admiten su perfil específico, Edición operativa o Administración. Consulta no puede recibir asignaciones. Asignar no otorga acceso ni impide colaborar a otros usuarios con permiso.
- Mi turno filtra por responsable del siguiente paso. El orden de atención es bloqueo de planta, aprobación, cotización, recepción, faltantes, preparación, programación y avance. Revisar también los pedidos vinculados cuando haya varias compras en paralelo. Se considera finalizada la orden con preparación cerrada y turnos terminados.
- Los cambios quedan en Actividad. Verificar que aparezca la versión sincronizada antes de entregar el trabajo a otra persona. Si aparece un conflicto, descargar primero la copia local pendiente en Equipo, recuperar la versión compartida y conciliar los cambios.
- Para validar con trabajo real, usar una sola orden acordada con los responsables y registrar los resultados de cada área. Comparar las cantidades físicas, las reservas, las entradas, el consumo y los partes. No duplicar pedidos ni despachos oficiales durante el ejercicio.

### Corte y reversión del piloto

1. Detener la edición en V9.6, confirmar que no queden cambios locales y registrar la última revisión. Si hubo modificaciones después de inicializar V9.7, comparar ambos respaldos y conciliar antes de operar. Las URL son independientes.
2. En V9.7 comprobar la recuperación del despliegue, iniciar sesión y ejecutar Revisión de datos, Verificar copia y Crear respaldo. Guardar la referencia y cotejar los saldos. Probar con dos sesiones, una en celular y otra en escritorio. Registrar discrepancias, responsables y revisión.
3. Ante pérdida de adjuntos, diferencias sin explicar, fallos de permisos o de sincronización, suspender las escrituras. Conservar ambos respaldos, los archivos y las copias pendientes. Ensayar la recuperación en memoria y comparar los movimientos posteriores al corte por identificador. Recuperar el enlace de V9.6 únicamente tras conciliar los cambios y obtener la aceptación operativa. Las asignaciones nuevas no se visualizan en V9.6. No borrar tablas ni sobrescribir la base anterior.
4. Una salida oficial requiere su propia migración y autorización. Este despliegue no se debe promover a producción.

## V9.8 · Gerencia y operación móvil

La primera instalación copia V9.7 en los grupos eo98_, rc98_ y ext98_ de la base de pruebas. Las URL anteriores mantienen sus datos. Conciliar cualquier escritura posterior en V9.7 antes de usar V9.8 para el piloto. Se mantiene el procedimiento de respaldo y reversión de V9.7, con V9.7 como punto de retorno. No promover esta rama.

- Panel gerencial se abre con Administración desde Inicio. Muestra la selección completa, sin recorte mensual. Las compras en soles incluyen IGV y excluyen pedidos y compras anulados. El saldo suma importes pendientes positivos. Los costos reales incluyen únicamente OP con costos registrados. La desviación suma el real menos el presupuesto solo cuando coinciden producto, versión y cantidad. No sumar compras y costos para calcular gasto total.
- Centro de alertas muestra incidencias dentro de la aplicación. No envía mensajes externos. Se actualiza al recibir datos y cada 30 segundos en pantalla. Una orden puede tener varias incidencias. Los retrasos corresponden a entregas abiertas vencidas, turnos atrasados y saldos de proveedores pasada la fecha de compra más el plazo indicado en días calendario. Se usa la hora de Lima. Los bloqueos se listan por separado.
- Faltantes aplica el cálculo de Producción por línea. La disponibilidad no reservada se consulta por OP y puede competir entre órdenes. En compra identifica ingresos pendientes y Reposición usa mínimos del almacén global. Los indicadores no generan pedidos ni reservas.
- Trazabilidad permite consultar fichas, reservas, movimientos, pedidos, recepciones, partes y costos registrados. Las órdenes con el mismo nombre de proyecto solo se agrupan si comparten identificador. Cada orden antigua sin vínculo conserva su propia opción. El historial usa las fechas y responsables disponibles. Una compra anulada aparece con su estado y su fecha original.
- Para verificar, entrar con Administración, comparar el resumen con Compras y Planta, filtrar un proyecto y seguir sus movimientos. Repetir desde un perfil operativo y comprobar que el panel gerencial redirige al centro de alertas. En celular los accesos de Inicio y las pestañas fijas permiten cambiar de vista sin perder la selección de proyecto.
