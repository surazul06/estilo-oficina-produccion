# Módulo de Compras: diseño

- **Fecha:** 2026-12-16
- **Estado:** borrador para aprobación del dueño del proyecto. Nada se construye hasta que se apruebe.
- **Contexto:** primer módulo de la idea "un módulo por rol o área, todos conectados, con vista general para el administrador". Este documento cubre solo Compras. Almacén y Coordinación se diseñan después, por separado, sobre lo que aquí se construya.

## 1. Intención y por qué

Hoy el encargado de compras recibe los pedidos del encargado de almacén y del jefe de planta por WhatsApp o por llamada. Cada uno lleva su propio Excel de lo que pide y entrega las facturas a la encargada de facturas (área de contabilidad y compras). El encargado de compras compra, paga a los proveedores y lleva un registro parcial de proveedores. No hay una lista oficial de proveedores, porque muchos productos son difíciles de conseguir y se buscan en la web o en tiendas físicas especializadas. Una misma necesidad a veces se reparte entre varios proveedores (por ejemplo 20 planchas de melamina gris: 12 de uno y 8 de otro).

**Problema:** nadie puede ver en un solo lugar qué se pidió, qué se compró, qué llegó, qué se pagó, a quién y para qué proyecto. El conocimiento de dónde se consigue cada cosa y a qué precio vive en la memoria del encargado.

**Qué se quiere:** que el pedido, la compra, la recepción, la factura y el pago queden registrados en la plataforma, ligados al proyecto o al stock, con el historial de dónde se compró cada cosa y a cuánto. Que Compras vea qué hay en almacén. Que el administrador lo vea todo.

## 2. Objetivos, no objetivos y antiobjetivos

**Objetivos**
1. Almacén y Planta crean sus pedidos en la plataforma, para un proyecto/ítem concreto o para reponer stock general.
2. Compras recibe los pedidos en una bandeja, cotiza, compra (incluso repartiendo una línea entre varios proveedores) y adjunta la factura.
3. Almacén confirma lo recibido; el stock sube a partir de esa confirmación.
4. Contabilidad (facturas) recibe y controla las facturas que suben Almacén y Planta.
5. Compras registra el pago: monto, fecha y a quién.
6. Cada material, accesorio o artículo acumula su historial: proveedor, precio, cantidad, fecha, contacto o enlace. La lista de proveedores se arma sola con lo que se cotiza y compra.
7. Compras ve el stock actual de almacén (solo lectura) y qué falta para cada proyecto (ya existe el cálculo).
8. Todos los roles ven el estado de sus pedidos, y cada uno ve en Pendientes lo que le toca.

**No objetivos (esta fase)**
- No se emiten pagos reales ni se conecta con bancos: solo se registra el pago.
- No se consultan precios de mercado automáticamente; los precios los registra Compras.
- No hay integración con WhatsApp (el aviso por WhatsApp puede seguir fuera de la plataforma).
- No es un sistema contable: no hay asientos, impuestos ni conciliación.
- Los módulos de Almacén y Coordinación quedan para la siguiente fase.

**Antiobjetivos (fracasaría aunque funcione)**
- Que quien controla las facturas pueda aprobar o pagar compras.
- Que los Excel actuales sigan siendo necesarios porque la plataforma es más lenta que ellos.
- Que se rompa el cálculo actual de requerimiento y compras de los proyectos.

## 3. Restricciones

Las del proyecto (`AGENTS.md`): `src/db/schema.ts` es la única fuente de datos y todo cambio genera migración; los roles son `ventas`, `diseno`, `coordinacion`, `planta`, `almacen`, `gerencia`, `admin` más los nuevos, nunca nombres de personas; la lógica de negocio va en `src/domain` como funciones puras con su prueba; primero la prueba, vista fallar; `bun test` en verde antes de cada commit; identificadores de dominio en español. Producción corre en Vercel con Turso; los archivos (facturas) usan el almacén de archivos existente.

## 4. Enfoques considerados

- **A. Módulo de Compras completo primero, con el pedido pensado para reutilizarse. (Elegido por el dueño, recomendado.)** Sale algo usable pronto y se valida con el encargado real. Los módulos de Almacén y Coordinación se arman después sobre el mismo pedido.
- **B. Armazón de todos los módulos primero.** Estructura ordenada pero tarda en entregar algo útil, y se diseñarían áreas sin haber hablado con sus encargados.
- **C. Solo ampliar Requerimiento y Materiales con precios y proveedores.** Rápido, pero no resuelve pedidos, pagos ni separación por rol.

## 5. Diseño

### 5.1 Roles y permisos
Dos roles nuevos:
- **compras** (el encargado): cotiza, compra, registra pagos. Es el único que registra pagos. No hay monto límite ni segunda aprobación: la compra no pasa por otra persona (confirmado por el dueño).
- **contabilidad** (la encargada de facturas): ve los comprobantes y los marca como controlados. No compra ni registra pagos.

**Quién ve qué** (confirmado por el dueño): precios, proveedores, cotizaciones, compras, comprobantes y pagos los ven **compras, contabilidad, gerencia, almacén y planta** (almacén y planta porque son quienes hacen los pedidos). **Ventas, diseño y coordinación ven solo el estado del pedido** (por ejemplo "pedido, comprado, recibido"), sin precios ni proveedores. El administrador ve todo. Hoy `puede` solo cubre acciones de escritura; esto exige agregar permisos de lectura, y los precios no deben salir en las respuestas de la API a los roles que no los ven, no solo ocultarse en pantalla.

Acciones nuevas (se suman a `src/domain/permisos.ts`): crear pedido (almacén, planta, coordinación, gerencia), gestionar compras y cotizaciones (compras), registrar recepción (almacén), subir comprobante (almacén, planta, compras), controlar comprobante (contabilidad), ver precios y proveedores (compras, contabilidad, gerencia, almacén, planta), registrar pago (compras). El administrador puede todo; el visor, nada. Ventas, diseño y coordinación ven solo el estado del pedido.

### 5.2 Datos nuevos (todo en `schema.ts` con su migración)
- **proveedor:** nombre, contacto, teléfono, enlace o dirección, notas. Se crea al vuelo al cotizar o comprar; sin lista previa.
- **pedido:** quién lo pide (rol y usuario), motivo: para un proyecto (con ítem opcional) o para reponer stock; fecha; estado general; nota.
- **línea de pedido:** artículo pedido (ver 5.3), color si aplica, cantidad, unidad, nota. Estado propio: pedida, cotizada, comprada (parcial o total), recibida (parcial o total).
- **cotización:** de una línea, con proveedor, precio unitario, cantidad disponible, plazo, enlace o contacto, fecha. Sirve para comparar sin comprar.
- **compra:** de una línea, con proveedor, cantidad, precio unitario, fecha. Una línea puede tener varias compras (reparto entre proveedores).
- **recepción:** quién y cuándo, cantidad recibida de una compra. Confirmada por Almacén; al confirmarla sube el stock del material y color.
- **comprobante** (factura o boleta de venta): tipo, archivo, número, proveedor, monto, fecha, quién lo subió; estado pendiente, controlado o en revisión, y quién y cuándo lo controló. Se asocia a una o varias compras. Una compra en efectivo también puede tener factura; si no la hay, se pide boleta de venta. Si el monto del comprobante no coincide con el de la compra, pasa a "en revisión" sin bloquear la compra, la recepción ni el pago.
- **pago:** de una compra o factura, monto, fecha, medio, registrado por Compras. Estado de pago visible en el pedido (sin pagar, pagado en parte, pagado).

### 5.3 Catálogo de artículos
Para no duplicar, se reutiliza la tabla `material` (ya tiene unidades de compra y consumo, color por stock y foto): se amplían sus tipos con herramienta, insumo, embalaje y eléctrico, para cubrir focos, tornillos, alicates, winchas, rollos de cartón y bolsas. El stock existente (por material y color) sirve tal cual. Se agrega a `material` una **ubicación en almacén** en texto libre ("estante 3, caja azul"), para el "dónde encontrar cada pieza". Un artículo que aún no existe en la biblioteca se crea desde el mismo pedido.

### 5.4 Pantallas
- **Compras (bandeja):** pedidos por atender, filtrables por proyecto, solicitante, estado y urgencia; abrir un pedido para cotizar, comprar, repartir entre proveedores y adjuntar factura.
- **Pedido:** detalle de líneas con cotizaciones, compras, recepciones, facturas y pagos, y su historial.
- **Mis pedidos (Almacén, Planta):** crear pedido y seguir su estado; confirmar recepciones; subir factura o boleta de venta.
- **Proveedores:** lista que crece con el uso, con qué se les compró y cuándo.
- **Historial de precios por artículo:** dónde se consiguió, a cuánto, con qué contacto o enlace.
- **Almacén (solo lectura para Compras):** stock actual y ubicación.
- **Facturas (Contabilidad):** pendientes y controladas.
- **Vista general del administrador:** resumen de pedidos por estado, pagos pendientes y compras por proyecto, tomada de los mismos datos.

### 5.5 Comunicación entre áreas
Se comunican por datos compartidos, no por mensajes: cada cambio de estado de un pedido aparece en la bandeja de Pendientes del rol al que le toca el siguiente paso (la pantalla Pendientes ya existe). No se envían notificaciones externas en esta fase.

### 5.6 Entrega por etapas (cada una usable por sí sola)
1. Roles nuevos, proveedores, artículos ampliados, pedidos y líneas, bandeja de Compras, recepción que sube el stock.
2. Cotizaciones, compras repartidas entre proveedores, historial de precios.
3. Facturas, control de Contabilidad y registro de pagos.
4. Vista general del administrador.

## 6. Decididas por mí (para que las revises)
- Un solo rol `compras` para quien compra y paga, y un rol `contabilidad` aparte para las facturas.
- Moneda soles; precio unitario tal como lo da el proveedor, con una marca de si incluye IGV.
- Reutilizar `material` como catálogo general en lugar de crear una tabla nueva.
- Ubicación en almacén como texto libre.
- El pago se registra, no se emite.
- Entrega en las 4 etapas de 5.6.
- **Lo comprado pero aún no recibido cuenta como "en camino"**: se muestra aparte en el requerimiento y reduce lo que falta por pedir, pero no se suma al stock hasta la recepción. Así dos personas no piden lo mismo dos veces. El cálculo actual no cambia: "en camino" es un dato más que se resta del faltante, con prueba que asegure que no se cuenta dos veces.
- **Lo recibido va al stock general**, sin reservarlo para un proyecto en esta fase; la prioridad entre proyectos sigue como hoy.
- **Unidades:** las líneas de pedido y de compra se expresan en la unidad de compra del material; al recibir, el stock sube con esa misma cantidad, sin conversión (el stock ya se guarda en unidad de compra). Un material sin color usa la misma clave "sin color" que ya usa el stock.
- **Una recepción equivocada se anula, no se borra**, igual que un despacho.
- **Comprobantes y pagos:** un comprobante (factura o boleta de venta) puede cubrir varias compras. El pago se registra contra la compra, y "pagado" se calcula contra el total de esa compra. Una compra puede estar temporalmente sin comprobante, y si el monto del comprobante no coincide con el de la compra pasa a "en revisión" sin bloquear nada (confirmado por el dueño).
- **Pendientes:** los pedidos para reponer stock aparecen en un grupo "Stock", aparte de los proyectos.
- **Los tipos nuevos de `material` (herramienta, insumo, embalaje, eléctrico) no aparecen en las pantallas de requerimiento de proyectos**, solo en Compras, Almacén y la biblioteca de materiales.
- **Cada usuario tiene un solo rol.** Los usuarios de los roles nuevos se crean con el mismo script que ya crea el resto (`bun run usuarios`).

## 7. Queda para quien lo construya
- Cantidades: confirmar si las unidades deben ser enteras o decimales para artículos generales (hoy `src/domain/unidades.ts` asume enteros en algún caso).
- Verificar que ampliar los tipos de `material` no altera el cálculo de requerimiento y optimización de los proyectos.
- Estados exactos y transiciones válidas de pedido, línea y factura, como funciones puras con prueba.
- Detalle de pantallas y textos en español.
- Qué ve cada rol en Pendientes para este módulo.
