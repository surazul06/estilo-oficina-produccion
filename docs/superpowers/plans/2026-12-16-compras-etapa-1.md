# Módulo de Compras, etapa 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Almacén y Planta crean pedidos en la plataforma; Compras los ve en una bandeja y registra compras; Almacén confirma la recepción y el stock sube.

**Architecture:** Tablas nuevas (proveedor, pedido, línea, compra, recepción) en `schema.ts`; el estado de una línea y de un pedido se calcula siempre a partir de compras y recepciones, con funciones puras en `src/domain/pedidos.ts`; rutas Hono en `src/api/rutas/pedidos.ts`; pantallas React nuevas. Los precios y proveedores se quitan de las respuestas de la API para los roles que no los ven.

**Tech Stack:** Bun, TypeScript estricto, Hono, Zod, Drizzle sobre libSQL, React 19, react-router 6, Tailwind 4, `bun test` con jsdom.

**Spec:** `docs/superpowers/specs/2026-12-16-modulo-compras-design.md` (secciones 5.1 a 5.3, 5.5 y 6). Esta es la etapa 1 de 5.6. Las etapas 2 (cotizaciones, historial de precios), 3 (comprobantes y pagos) y 4 (vista del administrador) tendrán su plan aparte.

## Global Constraints

- Reglas de `AGENTS.md`: `src/db/schema.ts` es la única fuente de datos y todo cambio genera migración (`bunx drizzle-kit generate --name=<nombre>`); identificadores de dominio en español; lógica de negocio solo en `src/domain` como funciones puras con su prueba; el código trabaja con roles, nunca con nombres de personas; primero la prueba, vista fallar.
- Tras cualquier cambio en `src/`: `bun run empacar` y confirmar también `api/index.mjs`; `bunx tsc --noEmit` limpio; `bun test` en verde antes de cada commit.
- Cada commit termina con las dos líneas `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` y `Claude-Session: https://claude.ai/code/session_01NytyuSoNo63xn8QMNHNXuc`. Agregar con `git add -A src api scripts docs package.json bun.lock tsconfig.json vite.config.ts`. Nunca subir `.env` ni `datos/`. No empujar a `main` sin aprobación expresa del dueño; sí a `feat/piloto`.
- Roles nuevos: `compras` y `contabilidad`. Quien compra (`compras`) no necesita segunda aprobación. Solo `compras` y `admin` registran compras.
- Ven **precios y proveedores**: `compras`, `contabilidad`, `gerencia`, `almacen`, `planta`, `admin`. Ven **solo el estado del pedido**: `ventas`, `diseno`, `coordinacion` y el visor (quien abre el enlace sin entrar).
- Moneda: soles. Precio unitario tal como lo da el proveedor, con marca `incluyeIgv`.
- Las líneas de pedido y de compra se expresan en la **unidad de compra** del material. El stock ya se guarda en unidad de compra (`PUT /api/materiales/:id/stock` valida con `esUnidadEntera(unidadCompra)`), así que al recibir se suma la cantidad tal cual, **sin factor de conversión** (esto corrige la línea de "Unidades" de la sección 6 del spec).
- Una recepción equivocada se anula (no se borra) y resta lo que había sumado.
- Pruebas web: el entorno de prueba no dispara `onChange` en inputs controlados de texto. Usar inputs sin control (`defaultValue`) con `onInput`, y `fireEvent.input` en las pruebas (ver `src/web/pages/Proyecto.tsx`, botón «Eliminar proyecto»).

## Review Focus

1. Pedir más de lo que se compró o recibir más de lo comprado: debe rechazarse sin dejar datos a medias.
2. Dos recepciones a la vez de la misma compra: no pueden pasar de la cantidad comprada ni duplicar el stock.
3. Anular una recepción cuando el stock actual ya es menor que lo recibido: se rechaza con conflicto.
4. Un rol sin permiso de ver precios pidiendo el detalle de un pedido: la respuesta no contiene `precioUnitario`, `proveedor` ni montos, en ningún campo.
5. Color con mayúsculas distintas («Negro» y «negro») al recibir: suma sobre la misma fila de stock, no crea otra.

---

## File Structure

- Modify `src/domain/tipos.ts`, `src/domain/permisos.ts` (+ test), `scripts/demo.ts`, `scripts/crear-usuarios-equipo.ts`: roles y permisos.
- Create `src/domain/pedidos.ts` (+ test): estados y validaciones puras.
- Modify `src/db/schema.ts` + migración nueva: tablas y campos.
- Create `src/api/rutas/pedidos.ts` (+ test): pedidos, líneas, compras, recepciones, proveedores.
- Modify `src/api/app.ts`, `src/api/rutas/materiales.ts` (+ test): montar rutas; tipos nuevos y ubicación.
- Modify `src/domain/pendientes.ts`, `src/api/rutas/pendientes*` (+ test): grupo «Stock».
- Create `src/web/pages/Pedidos.tsx`, `NuevoPedido.tsx`, `Pedido.tsx` (+ tests); modify `src/web/App.tsx` y el menú de navegación.

### Task 1: Roles `compras` y `contabilidad`, y permisos

**Files:** Modify `src/domain/tipos.ts`, `src/domain/permisos.ts`, `src/domain/permisos.test.ts`, `scripts/demo.ts`, `scripts/crear-usuarios-equipo.ts`; buscar con `grep -rn "gerencia" src scripts` cualquier otro lugar que liste todos los roles (etiquetas de rol en la web, `Record<Rol, …>`).

**Interfaces:**
- Produces: `ROLES` incluye `"compras"` y `"contabilidad"`. Acciones nuevas en `Accion`: `"pedido.crear"` (`almacen`, `planta`, `coordinacion`, `gerencia`), `"compra.registrar"` (`compras`), `"recepcion.registrar"` (`almacen`). Nueva `puedeVerPrecios(rol: RolSesion): boolean` verdadera para `compras`, `contabilidad`, `gerencia`, `almacen`, `planta`, `admin`; falsa para `ventas`, `diseno`, `coordinacion`, `visor`. `admin` puede todas las acciones.

- [ ] **Step 1: Pruebas en `permisos.test.ts`:** cada acción nueva con los roles exactos de arriba (y un rol no autorizado); `puedeVerPrecios` para los 9 roles + visor.
- [ ] **Step 2:** `bun test src/domain/permisos.test.ts`; debe fallar.
- [ ] **Step 3:** Implementar en `tipos.ts` y `permisos.ts`; completar los nombres «Compras» y «Contabilidad» en los dos scripts; corregir los tipos que `bunx tsc --noEmit` marque.
- [ ] **Step 4:** `bunx tsc --noEmit` limpio y `bun test`; deben pasar.
- [ ] **Step 5: Commit** «Roles compras y contabilidad y permisos del módulo de Compras».

### Task 2: Estados y validaciones del pedido (dominio puro)

**Files:** Create `src/domain/pedidos.ts`, `src/domain/pedidos.test.ts`.

**Interfaces:**
- Produces:
  - `type EstadoLinea = "pedida" | "comprada_parcial" | "comprada" | "recibida_parcial" | "recibida"`.
  - `estadoLinea(pedido: number, comprado: number, recibido: number): EstadoLinea`. `recibida` cuando `recibido >= pedido`; `recibida_parcial` cuando `0 < recibido < pedido`; si no, `comprada` cuando `comprado >= pedido`, `comprada_parcial` cuando `comprado > 0`, si no `pedida`. Tolerancia `1e-9`.
  - `type EstadoPedido = "pedido" | "en_compra" | "recibido_parcial" | "recibido"`; `estadoPedido(lineas: EstadoLinea[]): EstadoPedido` (todas `recibida` → `recibido`; alguna con recepción → `recibido_parcial`; alguna con compra → `en_compra`; si no, `pedido`).
  - `validarCompra(pedido: number, yaComprado: number, nueva: number): void` y `validarRecepcion(comprada: number, yaRecibido: number, nueva: number): void`; lanzan `ErrorDominio` (de `src/domain/errores.ts`) si `nueva <= 0` o si la suma pasa de lo pedido/comprado.

- [ ] **Step 1: Pruebas** (una por regla): pedida→comprada_parcial→comprada→recibida_parcial→recibida con 20 planchas (12 comprado, luego 8; recibido 12, luego 20); `estadoPedido` para cada resultado; `validarCompra(20, 12, 9)` lanza; `validarCompra(20, 12, 8)` no; `validarRecepcion(12, 12, 1)` lanza; cantidad 0 o negativa lanza.
- [ ] **Step 2:** `bun test src/domain/pedidos.test.ts`; debe fallar.
- [ ] **Step 3:** Implementar las cuatro funciones sin dependencias de base de datos.
- [ ] **Step 4:** Mismo comando; debe pasar.
- [ ] **Step 5: Commit** «Dominio de pedidos: estados y validaciones».

### Task 3: Tablas nuevas y campos de `material`

**Files:** Modify `src/db/schema.ts`; Create migración con `bunx drizzle-kit generate --name=compras_etapa_1`.

**Interfaces:**
- Produces (nombres de tabla en `snake_case`, columnas como el resto del esquema):
  - `material.tipo` suma `"herramienta" | "insumo" | "embalaje" | "electrico"`; `material.ubicacion` `text` nulo.
  - `proveedor`: `id`, `nombre` (único sin distinguir mayúsculas ni tildes; guardar además `nombreNormalizado` con `normalizarTexto`), `contacto`, `telefono`, `enlace`, `nota` (todos opcionales), `creadoEn`.
  - `pedido`: `id`, `solicitadoPor` → `usuario.id`, `rolSolicitante` (`ROLES`), `proyectoId` → `proyecto.id` nulo, `itemId` → `itemProyecto.id` nulo, `nota`, `creadoEn`.
  - `lineaPedido` (`linea_pedido`): `id`, `pedidoId`, `materialId`, `color` nulo, `cantidad` real (> 0, con `check`), `nota`.
  - `compra`: `id`, `lineaId`, `proveedorId`, `cantidad` real (> 0), `precioUnitario` real (≥ 0), `incluyeIgv` booleano, `fecha`, `registradoPor`, `creadoEn`.
  - `recepcion`: `id`, `compraId`, `cantidad` real (> 0), `fecha`, `registradoPor`, `anuladaEn` nulo, `anuladaPor` nulo, `creadoEn`.

- [ ] **Step 1:** Comprobar que `src/api/prueba.ts` aplica las migraciones al crear la base de prueba; escribir en `src/api/rutas/pedidos.test.ts` una primera prueba «las tablas de compras existen y aceptan una fila de cada una» (insertar proveedor, pedido, línea, compra, recepción) y ver fallar.
- [ ] **Step 2:** Editar `schema.ts`, generar la migración y revisar el SQL generado.
- [ ] **Step 3:** `bunx tsc --noEmit` y `bun test src/api/rutas/pedidos.test.ts`; deben pasar.
- [ ] **Step 4: Commit** «Esquema de Compras: proveedores, pedidos, compras y recepciones».

### Task 4: API de pedidos (crear, listar, detalle) con precios filtrados

**Files:** Create `src/api/rutas/pedidos.ts`; Modify `src/api/app.ts` (montar `rutasPedidos(deps)` bajo `/api`), `src/api/rutas/pedidos.test.ts`.

**Interfaces:**
- Consumes: `guardia("pedido.crear")`, `puedeVerPrecios`, `estadoLinea`, `estadoPedido`.
- Produces: `rutasPedidos(deps: Deps): Hono`.
  - `POST /pedidos` cuerpo `{ proyectoId?, itemId?, nota?, lineas: [{ materialId, color?, cantidad, nota? }] }` (mínimo 1 línea; `itemId` exige `proyectoId` y que el ítem sea de ese proyecto) → `201 { id }`. Una cantidad ≤ 0 o un `materialId` inexistente → error de dominio y no se crea nada (usar `db.batch`).
  - `GET /pedidos?estado=&proyectoId=` (cualquier sesión) → `[{ id, solicitante, proyecto, motivo: "proyecto" | "stock", creadoEn, estado }]`.
  - `GET /pedidos/:id` → pedido con `lineas: [{ id, material, color, cantidad, unidad, estado, comprado, recibido, compras?: [{ id, proveedor, cantidad, precioUnitario, incluyeIgv, fecha, recibido }] }]`. Si `!puedeVerPrecios(rol)`, el campo `compras` **no existe** en la respuesta; `comprado` y `recibido` (cantidades) sí.

- [ ] **Step 1: Pruebas:** crea un pedido de reposición (sin proyecto) y uno para un ítem de `proyectoConItems`; rechaza cantidad 0, material inexistente (sin dejar fila de pedido) e ítem de otro proyecto; `almacen` y `planta` pueden crear, `ventas` y `compras` no (403); el listado filtra por estado; **para `ventas`, `diseno`, `coordinacion` y visor el JSON completo del detalle no contiene la cadena `precioUnitario` ni el nombre del proveedor** (tras registrar una compra con ayuda de la Task 5, o insertándola directo en la base).
- [ ] **Step 2:** `bun test src/api/rutas/pedidos.test.ts`; debe fallar.
- [ ] **Step 3:** Implementar rutas; calcular `comprado` y `recibido` por línea con consultas agrupadas (sin N+1) contando solo recepciones no anuladas.
- [ ] **Step 4:** Mismo comando; debe pasar.
- [ ] **Step 5: Commit** «API de pedidos con precios solo para los roles autorizados».

### Task 5: Registrar compras y proveedores

**Files:** Modify `src/api/rutas/pedidos.ts`, `src/api/rutas/pedidos.test.ts`.

**Interfaces:**
- Produces:
  - `POST /pedidos/lineas/:lineaId/compras` (`guardia("compra.registrar")`) cuerpo `{ proveedor: { id } | { nombre, contacto?, telefono?, enlace?, nota? }, cantidad, precioUnitario, incluyeIgv, fecha? }` → `201 { id }`. Con `nombre` busca primero un proveedor existente por nombre normalizado y lo reutiliza; si no existe, lo crea. Valida con `validarCompra(linea.cantidad, yaComprado, cantidad)`. Una línea admite varias compras (reparto entre proveedores). La suma se vuelve a comprobar dentro del propio `INSERT` (mismo patrón que `POST /items/:id/despachos`).
  - `GET /proveedores` (`puedeVerPrecios`, si no 403) → lista ordenada por nombre.

- [ ] **Step 1: Pruebas:** 20 planchas = compra de 12 al proveedor «Maderera Sur» + compra de 8 a «Tableros Lima»: estado de la línea pasa de `pedida` a `comprada_parcial` a `comprada`; una tercera compra se rechaza (conflicto); «MADERERA SUR» reutiliza el proveedor (no duplica); `almacen` recibe 403 al comprar; `ventas` recibe 403 en `GET /proveedores`; dos compras simultáneas que juntas pasan de lo pedido: solo una entra.
- [ ] **Step 2:** Correr; debe fallar. **Step 3:** Implementar. **Step 4:** Correr; debe pasar.
- [ ] **Step 5: Commit** «Compras repartidas entre proveedores».

### Task 6: Recepción que sube el stock (y su anulación)

**Files:** Modify `src/api/rutas/pedidos.ts`, `src/api/rutas/pedidos.test.ts`.

**Interfaces:**
- Produces:
  - `POST /compras/:compraId/recepciones` (`guardia("recepcion.registrar")`) cuerpo `{ cantidad, fecha? }` → `201 { id }`. En una sola transacción (`db.batch`): inserta la recepción y suma `cantidad` a la fila de `stock` del material y color de la línea (crea la fila si no existe; el color se compara con `normalizarTexto`, igual que `PUT /api/materiales/:id/stock`; sin color usa `color = null`). Valida con `validarRecepcion` y recomprueba la suma dentro del `INSERT`.
  - `DELETE /recepciones/:id` (`guardia("recepcion.registrar")`): marca `anuladaEn`/`anuladaPor` y resta la cantidad del stock; si el stock actual es menor que la cantidad, responde conflicto y no cambia nada. Anular dos veces → conflicto.

- [ ] **Step 1: Pruebas:** recibir 12 de una compra de 12 sube el stock de 0 a 12 y la línea queda `recibida_parcial` (de 20 pedidas); recibir 13 se rechaza y no cambia el stock; «Negro» y luego «negro» suman en la misma fila; anular resta y la línea vuelve a `comprada`; anular con stock ya consumido (bajado a mano a 5) → conflicto y el stock sigue en 5; solo `almacen` y `admin` pueden (403 para `compras`); dos recepciones simultáneas de 12 sobre una compra de 12: solo una entra.
- [ ] **Step 2:** Correr; debe fallar. **Step 3:** Implementar. **Step 4:** Correr; debe pasar.
- [ ] **Step 5: Commit** «Recepción de compras con ajuste de stock y anulación».

### Task 7: Tipos nuevos y ubicación en `material`

**Files:** Modify `src/api/rutas/materiales.ts`, `src/api/rutas/materiales.test.ts`, `src/web/pages/Materiales.tsx` (+ test).

**Interfaces:**
- Produces: el esquema Zod de `POST /api/materiales` y `PATCH /api/materiales/:id` acepta los cuatro tipos nuevos y `ubicacion` (texto, máx. 120, nulo permitido); `GET /api/materiales` devuelve `ubicacion`. En la pantalla Materiales el formulario ofrece los tipos nuevos y un campo «Ubicación en almacén», que `almacen` puede editar; la lista muestra la ubicación.

- [ ] **Step 1: Pruebas:** crear un material `tipo: "insumo"` (por ejemplo «Bolsa de polietileno», unidad `bolsa`, factor 1) con ubicación «estante 3»; el cálculo de requerimiento de `proyectoConItems` sigue dando los mismos números (la prueba existente debe seguir pasando sin cambios); en la web se muestra la ubicación y se puede editar.
- [ ] **Step 2:** Correr; debe fallar. **Step 3:** Implementar. **Step 4:** Correr; debe pasar.
- [ ] **Step 5: Commit** «Materiales: tipos de insumo y ubicación en almacén».

### Task 8: Grupo «Stock» en Pendientes

**Files:** Read `src/domain/pendientes.ts` y la ruta que lo alimenta; Modify ambos y `src/web/pages/Pendientes.tsx` (+ pruebas).

**Interfaces:**
- Produces: Pendientes agrupa hoy por proyecto; se agrega un grupo `«Stock»` (sin proyecto) para pedidos de reposición. Qué ve cada rol: `compras` los pedidos con líneas en estado `pedida` o `comprada_parcial`; `almacen` las compras con cantidad por recibir (líneas `comprada` o `recibida_parcial`); `planta` y `almacen` también sus propios pedidos aún sin atender.

- [ ] **Step 1: Pruebas** del dominio (puro) y de la pantalla con un pedido de reposición y uno de proyecto: aparecen bajo «Stock» y bajo el proyecto respectivamente, y para `ventas` no aparece nada de Compras.
- [ ] **Step 2:** Correr; debe fallar. **Step 3:** Implementar. **Step 4:** Correr; debe pasar.
- [ ] **Step 5: Commit** «Pendientes: pedidos de Compras y grupo Stock».

### Task 9: Pantallas de pedidos

**Files:** Create `src/web/pages/Pedidos.tsx`, `NuevoPedido.tsx`, `Pedido.tsx` y un `.test.tsx` por cada una; Modify `src/web/App.tsx` (rutas `/pedidos`, `/pedidos/nuevo`, `/pedidos/:id`) y el menú de navegación (enlace «Pedidos», visible para todos los roles con sesión).

**Interfaces:**
- Consumes: las rutas de las tareas 4 a 6.
- Produces: **Pedidos**: lista con filtro por estado, grupo «Stock» o proyecto, y botón «Nuevo pedido» (`pedido.crear`). **NuevoPedido**: elegir motivo (proyecto/ítem o reposición de stock), agregar líneas buscando el material (por nombre; si no existe, enlace a Materiales), cantidad en su unidad de compra, nota. **Pedido**: líneas con estado; para `compras`, formulario «Registrar compra» (proveedor por nombre o nuevo, cantidad, precio, incluye IGV); para `almacen`, botón «Confirmar recepción» por compra con cantidad, y «Anular» en cada recepción. Los roles sin permiso de ver precios no ven columnas de precio ni proveedor.

- [ ] **Step 1: Pruebas** (una por pantalla, con `entornoWeb` y `respuesta`): Pedidos muestra el pedido de reposición bajo «Stock» y oculta «Nuevo pedido» para `ventas`; NuevoPedido envía el cuerpo correcto con `fireEvent.input`; Pedido para `compras` muestra el formulario de compra y para `ventas` no muestra ninguna palabra de precio ni proveedor.
- [ ] **Step 2:** Correr; debe fallar. **Step 3:** Implementar siguiendo el estilo de `Proyecto.tsx` (componentes de `src/web/ui` y el kit existente). **Step 4:** Correr; debe pasar.
- [ ] **Step 5:** `bun run empacar`, `bunx tsc --noEmit`, `bun test` completo y `bun run build`; commit «Pantallas de pedidos de Compras» y `git push origin feat/piloto`.

## Cierre de la etapa

- Actualizar la sección 6 del spec con la línea de unidades corregida (sin factor).
- Avisar al dueño: `bun run migrar` en producción antes de usar los pedidos, `bun run usuarios` para crear los usuarios `compras` y `contabilidad`, y la revisión de Codex de esta etapa con `docs/superpowers/review-prompt.md`. Subir a `main` solo con su aprobación expresa.
