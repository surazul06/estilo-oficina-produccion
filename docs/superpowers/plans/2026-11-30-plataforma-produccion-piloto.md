# Plataforma de producción y despiece (piloto): plan de implementación

> **Para agentes:** SUB-SKILL REQUERIDA: usar superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para implementar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`) para seguimiento.

**Objetivo:** construir el piloto de la plataforma web que guarda la biblioteca de modelos de mobiliario, controla la revisión técnica de cada ítem con un candado de aprobación, calcula la explosión de materiales y reparte el trabajo entre melamina y metal.

**Arquitectura:** una aplicación TypeScript en un solo repositorio. La lógica de negocio vive en funciones puras (`src/domain`), probadas sin base de datos. Una API Hono con Zod las expone sobre Drizzle y libSQL. Un frontend React (PWA) consume esa API. Se despliega en Vercel con la base de datos en Turso.

**Stack:** Bun (desarrollo y pruebas), TypeScript, Hono, Zod, Drizzle ORM sobre libSQL (`@libsql/client`), Better Auth, React, Vite, Tailwind CSS, shadcn/ui, Vercel Blob para archivos.

**Spec:** `docs/superpowers/specs/2026-11-30-plataforma-produccion-piloto-design.md`

## Restricciones globales

Cada tarea las cumple, además de sus propios requisitos.

- Interfaz y datos en español (Perú). Los identificadores de dominio del código también van en español (`itemProyecto`, `versionModelo`); los términos técnicos van en inglés.
- Aplicación web responsiva (PWA) para PC, tablet y celular, sin instalar nada ni licencias por usuario. No se exige uso sin conexión.
- Despliegue en Vercel; base de datos en Turso (libSQL); mismo driver en desarrollo y producción.
- Cuerpo de petición de las funciones de Vercel limitado a 4,5 MB: los PDF y fotos se suben directamente al almacenamiento.
- Archivos permitidos: PDF, JPEG, PNG y WebP. Los planos no son públicos.
- Cuentas solo por invitación, con correo y contraseña. No se cargan DNI ni teléfonos.
- Estados del ítem: `por_revisar` → `observado` → `aprobado_tecnico` → `liberado`.
- Candado: solo `aprobado_tecnico` y `liberado` entran en el cálculo de materiales. El paso de Wagner (`liberado`) se construye pero queda en espera: con `LIBERACION_ACTIVA=false` (valor por defecto) Planta ve los ítems `aprobado_tecnico`; con `true`, solo los `liberado`.
- Al aprobar un ítem se congela la versión del modelo. Reabrir un ítem lo devuelve a `por_revisar` con el número de revisión +1 y conserva el historial. Todo retroceso exige motivo escrito.
- Un modelo es una lista plana de piezas y accesorios, sin subensambles. Un ítem corresponde a un solo modelo. Color y acabado son del ítem, no del modelo.
- Origen de cada pieza: `melamina`, `metal` o `tercero`.
- Las piezas de melamina llevan largo, ancho, veta y canto por lado (L1, L2 a lo largo; A1, A2 a lo ancho): sin canto, `delgado` o `grueso`.
- Planchas y tubos: manda el requerimiento optimizado que registra Planta. Accesorios: salen del despiece por la cantidad del ítem. El sistema no optimiza cortes.
- Fórmula de estimación: `cantidad × consumoPorUnidad ÷ factorConversion × (1 + merma)`. Faltante: `max(0, requerido − stock)`.
- El stock se lleva por material y color (por ejemplo, 5 planchas negro, 10 Griss, 3 Rovere) y lo edita Almacén a mano. Si la fecha de actualización supera `STOCK_VIGENTE_DIAS` (30 por defecto) o no existe, la pantalla lo avisa.
- Cada cambio de estado de un ítem guarda su marca de tiempo.
- Norma aplicable por proyecto: `minedu_ebr` o `expediente`. El checklist depende de ella y guarda la versión de la norma.
- Roles: `ventas`, `diseno`, `coordinacion`, `planta`, `almacen`, `gerencia`. El código trabaja con roles, nunca con nombres de personas.

## Foco de revisión

Entradas que el spec no menciona y que más probablemente fallen. Cada una tiene su prueba en la tarea indicada.

1. **Cantidad de un ítem en 0, negativa o decimal.** Se rechaza con un error claro; el cálculo nunca devuelve negativos. (Tareas 4 y 10)
2. **Material con factor de conversión 0 o merma fuera de 0–1.** No debe dividir entre cero ni producir cifras absurdas. (Tareas 4 y 6)
3. **Se edita o se marca obsoleto un modelo después de aprobar un ítem.** El ítem y su requerimiento no cambian. (Tarea 10)
4. **Stock sin dato o vencido.** No se inventa un faltante: se muestra "sin dato" o el aviso. (Tareas 4 y 15)
5. **Archivo de tipo o tamaño no permitido** (por ejemplo `.exe`, o un PDF de 40 MB). Se rechaza antes de subir. (Tarea 8)

## Proceso de ejecución por partes

El trabajo se hace en cuatro partes. Al final de cada una hay una **puerta de revisión**: se pide a Codex (panel de Codex en Herdr) que revise el diff de la parte con `docs/superpowers/review-prompt.md`, se corrigen los hallazgos y solo entonces se sigue.

| Parte | Tareas | Contenido |
|---|---|---|
| A | 1–5 | Fundamentos: esqueleto, esquema de datos, lógica de negocio, roles |
| B | 6–11b | API completa |
| C | 12–15 | Pantallas |
| D | 16–18 | Carga asistida con Gemini, despliegue, aceptación |

Reparto de herramientas: Claude para las partes A y B (arquitectura, datos, reglas); Gemini para leer los PDF reales en la tarea 16; Codex para las puertas de revisión.

## Estructura de archivos

```
AGENTS.md                         convenciones para cualquier agente
docs/superpowers/review-prompt.md prompt fijo de las revisiones de Codex
api/index.ts                      entrada de la función Vercel (re-exporta la app)
vercel.json                       reescrituras /api/* y salida estática
src/domain/tipos.ts               tipos compartidos (Rol, EstadoItem, Area, ...)
src/domain/errores.ts             ErrorDominio
src/domain/estados.ts             máquina de estados del ítem
src/domain/explosion.ts           explosión de materiales y piezas por área
src/domain/permisos.ts            matriz rol → acciones
src/db/schema.ts                  esquema Drizzle (fuente de verdad de los datos)
src/db/cliente.ts                 crearDb, crearDbMemoria
src/api/app.ts                    crearApp(deps)
src/api/auth.ts                   Better Auth, resolverUsuario, guardia por acción
src/api/archivos.ts               AlmacenArchivos (Blob, disco local, falso)
src/api/rutas/                    materiales, modelos, archivos, checklists, proyectos, items, requerimiento
src/web/                          React: main, App, api, páginas y componentes
scripts/                          crear-usuario, migrar, propuesta-despiece, cargar-propuesta
```

---

## Parte A: fundamentos

### Task 1: Esqueleto, convenciones y salud

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore` (incluye `.env`, `*.db`, `datos/`), `AGENTS.md`, `docs/superpowers/review-prompt.md`, `src/api/app.ts`
- Test: `src/api/app.test.ts`

**Interfaces:**
- Produces: `crearApp(): Hono`, con `GET /api/salud` → `200 {"ok":true}`

- [ ] **Step 1: Escribir la prueba que falla**

```ts
import { test, expect } from "bun:test";
import { crearApp } from "./app";

test("GET /api/salud responde ok", async () => {
  const res = await crearApp().request("/api/salud");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});
```

- [ ] **Step 2: Ejecutar y ver que falla.** Run: `bun test src/api/app.test.ts` → FAIL `Cannot find module './app'`.
- [ ] **Step 3: Implementar** `crearApp` en `src/api/app.ts`, y crear `AGENTS.md` con: comandos (`bun test`, `bun run dev`), regla "el esquema `src/db/schema.ts` es la única fuente de los datos", identificadores en español, "toda lógica de negocio va en `src/domain` con prueba", "nunca subir `.env` ni `datos/`". Crear `review-prompt.md` con el prompt de revisión: revisar el diff contra el spec y las restricciones globales, listar solo defectos reales con archivo y línea.
- [ ] **Step 4: Ejecutar y ver que pasa.** Run: `bun test src/api/app.test.ts` → PASS.
- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: esqueleto, convenciones y endpoint de salud"
```

### Task 2: Esquema de datos y cliente libSQL

**Files:**
- Create: `src/db/schema.ts`, `src/db/cliente.ts`, `drizzle.config.ts`, `src/db/migraciones/` (generado)
- Test: `src/db/schema.test.ts`

**Interfaces:**
- Produces: `type Db`; `crearDb(url: string, authToken?: string): Db` (ejecuta `PRAGMA foreign_keys = ON`); `crearDbMemoria(): Promise<Db>` (aplica las migraciones); todas las tablas exportadas de `schema.ts`.

Tablas y columnas esenciales (ids `text` con `crypto.randomUUID()`, fechas como `integer` en milisegundos):

```
usuario(id, nombre, correo único, rol, creadoEn)   // compatible con Better Auth; la tarea 5 agrega sesión/cuenta
material(id, nombre, tipo, espesorMm null, unidadCompra, unidadConsumo, factorConversion, merma, planchaLargoMm null, planchaAnchoMm null)
stock(id, materialId→material, color null, cantidad, actualizadoEn) único(materialId, color)
modelo(id, codigo único, nombre, nivel, categoria)
versionModelo(id, modeloId→modelo, numero, estado[borrador|validada|obsoleta], fuente[manual|propuesta_ia], normaRef, planoArchivoId null, validadaPor null, validadaEn null, notas) único(modeloId, numero)
pieza(id, versionModeloId→versionModelo, nombre, area[melamina|metal|tercero], materialId null→material, consumoPorUnidad, claveColor null, largoMm null, anchoMm null, espesorMm null, respetarVeta default false, cantoL1 null, cantoL2 null, cantoA1 null, cantoA2 null [null|delgado|grueso], ranuras json null, notas)
accesorioModelo(id, versionModeloId, materialId→material, cantidadPorUnidad, area[melamina|metal], claveColor null)
proyecto(id, nombre, cliente, codigoOp, fechaInicio, fechaDespacho, normaAplicable[minedu_ebr|expediente], estado)
itemProyecto(id, proyectoId, descripcion, cantidad, versionModeloId null, versionCongeladaId null, estado, revision, colores json, archivoFuenteId null, paginaFuente null)
cambioEstadoItem(id, itemId, desde, hacia, usuarioId, motivo null, creadoEn)
checklistNorma(id, norma, version, vigente)
puntoChecklist(id, checklistId, clave estable, texto, orden)
revision(id, itemId, numeroRevision, usuarioId, resultado, observaciones, puntosMarcados json, creadoEn)
archivo(id, tipo, clave, nombreOriginal, tamanoBytes, subidoPor, creadoEn)
optimizado(id, proyectoId, materialId, color null, cantidad, archivoId null→archivo, registradoPor, registradoEn) único(proyectoId, materialId, color)
```

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("inserta y lee un modelo con versión y pieza", async () => { /* insert + select; espera nombre "Mesa 2.00x1.00" */ });
test("rechaza una pieza con versionModeloId inexistente", async () => {
  await expect(db.insert(pieza).values({ ...base, versionModeloId: "no-existe" })).rejects.toThrow();
});
test("rechaza dos versiones con el mismo número del mismo modelo", async () => { /* unique(modeloId, numero) */ });
test("rechaza dos optimizados del mismo proyecto, material y color", async () => { /* unique */ });
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/db/schema.test.ts` → FAIL.
- [ ] **Step 3: Implementar** el esquema Drizzle y el cliente; generar la migración con `bunx drizzle-kit generate`. El driver es `@libsql/client` con URL `file:local.db` en desarrollo y `libsql://...` en producción.
- [ ] **Step 4: Ejecutar y ver que pasan.** Run: `bun test src/db/schema.test.ts` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: esquema de datos y cliente libSQL"`

### Task 3: Máquina de estados del ítem

**Files:**
- Create: `src/domain/tipos.ts`, `src/domain/errores.ts`, `src/domain/estados.ts`
- Test: `src/domain/estados.test.ts`

**Interfaces:**
- Produces: tipos `Rol`, `EstadoItem`, `Area`; `class ErrorDominio extends Error`; `transicionPermitida(desde: EstadoItem, hacia: EstadoItem, rol: Rol): boolean`; `aplicarTransicion(item: { estado: EstadoItem; revision: number }, hacia: EstadoItem, rol: Rol, motivo?: string): { estado: EstadoItem; revision: number }` (lanza `ErrorDominio`).

Reglas: `por_revisar→observado|aprobado_tecnico` (diseno); `observado→por_revisar` (ventas, diseno, gerencia); `aprobado_tecnico→liberado` (coordinacion, gerencia); `liberado→aprobado_tecnico` (coordinacion, gerencia, con motivo); `aprobado_tecnico|liberado→observado` (diseno, con motivo); `aprobado_tecnico|liberado→por_revisar` (ventas, diseno, gerencia, con motivo; `revision + 1`).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("diseno aprueba un ítem por revisar", () =>
  expect(aplicarTransicion({ estado: "por_revisar", revision: 1 }, "aprobado_tecnico", "diseno"))
    .toEqual({ estado: "aprobado_tecnico", revision: 1 }));
test("planta no puede aprobar", () => expect(transicionPermitida("por_revisar", "aprobado_tecnico", "planta")).toBe(false));
test("no se puede liberar un ítem por revisar", () => expect(transicionPermitida("por_revisar", "liberado", "coordinacion")).toBe(false));
test("reabrir un liberado sube la revisión y exige motivo", () => {
  expect(() => aplicarTransicion({ estado: "liberado", revision: 1 }, "por_revisar", "ventas")).toThrow(ErrorDominio);
  expect(aplicarTransicion({ estado: "liberado", revision: 1 }, "por_revisar", "ventas", "plano corregido"))
    .toEqual({ estado: "por_revisar", revision: 2 });
});
test("quitar la liberación sin motivo falla", () =>
  expect(() => aplicarTransicion({ estado: "liberado", revision: 1 }, "aprobado_tecnico", "coordinacion")).toThrow(ErrorDominio));
test("un motivo en blanco cuenta como ausente", () =>
  expect(() => aplicarTransicion({ estado: "liberado", revision: 1 }, "aprobado_tecnico", "coordinacion", "   ")).toThrow(ErrorDominio));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/domain/estados.test.ts` → FAIL.
- [ ] **Step 3: Implementar** con una tabla de transiciones `{ desde, hacia, roles, exigeMotivo, subeRevision }`.
- [ ] **Step 4: Ejecutar y ver que pasan.** Run: `bun test src/domain/estados.test.ts` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: máquina de estados del ítem"`

### Task 4: Explosión de materiales

**Files:**
- Create: `src/domain/explosion.ts`
- Test: `src/domain/explosion.test.ts`

**Interfaces:**
- Consumes: `EstadoItem`, `Area`, `ErrorDominio` (tarea 3).
- Produces: tipos `MaterialCalculo`, `StockRegistrado`, `ComponenteModelo`, `ItemCalculo`, `OptimizadoRegistrado`, `LineaRequerimiento`, `PedidoTercero`, `LineaArea`, `ResultadoExplosion` y las funciones:

```ts
type ClaveColor = "melamina" | "canto" | "metal" | "regaton" | "asiento";
interface MaterialCalculo { id: string; nombre: string; factorConversion: number; merma: number }
interface StockRegistrado { materialId: string; color: string | null; cantidad: number; actualizadoEn: Date }
interface ComponenteModelo { materialId: string | null; origen: Area; consumoPorUnidad: number; claveColor: ClaveColor | null; descripcion: string; largoMm: number | null; anchoMm: number | null }
interface ItemCalculo { itemId: string; estado: EstadoItem; cantidad: number; colores: Partial<Record<ClaveColor, string>>; componentes: ComponenteModelo[] }
interface OptimizadoRegistrado { materialId: string; color: string | null; cantidad: number }
interface LineaRequerimiento { materialId: string; color: string | null; estimado: number; optimizado: number | null; requerido: number; origenDato: "estimado" | "optimizado"; stock: number | null; faltante: number | null; stockDesactualizado: boolean }
interface PedidoTercero { itemId: string; descripcion: string; cantidad: number }
interface LineaArea { itemId: string; materialId: string | null; descripcion: string; cantidadTotal: number }
interface ResultadoExplosion { lineas: LineaRequerimiento[]; pedidosTerceros: PedidoTercero[] }

explotarMateriales(a: { items: ItemCalculo[]; materiales: MaterialCalculo[]; optimizados: OptimizadoRegistrado[]; stocks: StockRegistrado[]; ahora: Date; diasStockVigente?: number }): ResultadoExplosion
piezasPorArea(items: ItemCalculo[], area: "melamina" | "metal"): LineaArea[]
areaPiezasM2(items: ItemCalculo[], materialId: string, color: string | null): number   // Σ largo × ancho × cantidad del ítem × cantidad por unidad, solo ítems aprobados
verificarOptimizado(a: { areaPiezasM2: number; areaPlanchaM2: number; planchas: number; umbralUtilizacion?: number }): { minimoTeorico: number; utilizacion: number; aviso: "ninguno" | "por_debajo_del_minimo" | "muy_ajustado" }   // umbral por defecto 0.95
```

- [ ] **Step 1: Escribir las pruebas que fallan** (material de prueba: `factorConversion 4`, `merma 0.1`)

```ts
test("estima planchas: 20 × 1.5 ÷ 4 × 1.1 = 8.25", () => expect(linea.estimado).toBeCloseTo(8.25));
test("accesorio: 20 × 4 regatones = 80", () => expect(linea.requerido).toBe(80));
test("ignora ítems por revisar y observados", () => expect(res.lineas).toEqual([]));
test("incluye aprobado_tecnico y liberado", () => expect(res.lineas.length).toBe(1));
test("el optimizado manda sobre la estimación", () => {
  expect(linea.requerido).toBe(9); expect(linea.origenDato).toBe("optimizado"); expect(linea.estimado).toBeCloseTo(8.25);
});
test("separa por color: Haya y Blanco son líneas distintas", () => expect(res.lineas.length).toBe(2));
test("faltante = max(0, requerido − stock)", () => { expect(a.faltante).toBe(0); expect(b.faltante).toBeCloseTo(3.25); });
test("sin registro de stock para ese material y color → faltante null", () => expect(linea.faltante).toBeNull());
test("el stock se compara por color: 5 Negro y 10 Griss; 8 de Negro falta 3, 8 de Griss no falta", () => {
  expect(lineaNegro.faltante).toBe(3); expect(lineaGriss.faltante).toBe(0);
});
test("stock de hace 31 días con vigencia 30 → desactualizado", () => expect(linea.stockDesactualizado).toBe(true));
test("piezas de terceros no consumen material y salen como pedido", () => expect(res.pedidosTerceros).toEqual([{ itemId: "i1", descripcion: "Asiento polipropileno", cantidad: 62 }]));
test("factorConversion 0 lanza ErrorDominio", () => expect(() => explotarMateriales(conFactorCero)).toThrow(ErrorDominio));
test("cantidad 0 o negativa lanza ErrorDominio", () => expect(() => explotarMateriales(conCantidadNegativa)).toThrow(ErrorDominio));
test("piezasPorArea(metal) lista solo piezas de metal con su total", () => expect(piezasPorArea(items, "metal")).toEqual([{ itemId: "i1", materialId: "tubo", descripcion: "Pata", cantidadTotal: 80 }]));
test("areaPiezasM2: 21 techos de 400×450 = 3.78 m²", () => expect(areaPiezasM2(itemsCajonera, "melamina", "panela")).toBeCloseTo(3.78));
test("45.4 m² en planchas de 5.246 m²: 9 planchas → minimoTeorico 9 y muy_ajustado (96 %)", () =>
  expect(verificarOptimizado({ areaPiezasM2: 45.4, areaPlanchaM2: 5.246, planchas: 9 })).toMatchObject({ minimoTeorico: 9, aviso: "muy_ajustado" }));
test("8 planchas para 45.4 m² → por_debajo_del_minimo", () =>
  expect(verificarOptimizado({ areaPiezasM2: 45.4, areaPlanchaM2: 5.246, planchas: 8 }).aviso).toBe("por_debajo_del_minimo"));
test("10 planchas para 45.4 m² → ninguno", () =>
  expect(verificarOptimizado({ areaPiezasM2: 45.4, areaPlanchaM2: 5.246, planchas: 10 }).aviso).toBe("ninguno"));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/domain/explosion.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `explotarMateriales` y `piezasPorArea` como funciones puras. Agrupar por `(materialId, color)`, donde `color = item.colores[componente.claveColor] ?? null`.
- [ ] **Step 4: Ejecutar y ver que pasan.** Run: `bun test src/domain/explosion.test.ts` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: explosión de materiales con optimizado, color, terceros y stock"`

### Task 5: Permisos y autenticación

**Files:**
- Create: `src/domain/permisos.ts`, `src/api/auth.ts`, `scripts/crear-usuario.ts`
- Modify: `src/api/app.ts`, `src/db/schema.ts` (tablas de sesión, cuenta y verificación de Better Auth), `src/api/app.test.ts`
- Test: `src/domain/permisos.test.ts`, `src/api/auth.test.ts`

**Interfaces:**
- Consumes: `Rol` (tarea 3), `Db` (tarea 2).
- Produces: `type Accion = "proyecto.crear" | "item.cargar" | "biblioteca.editar" | "checklist.editar" | "item.revisar" | "item.liberar" | "stock.editar" | "optimizado.registrar"`; `puede(rol: Rol, accion: Accion): boolean`; `interface Config { liberacionActiva: boolean; diasStockVigente: number }`; `interface Usuario { id: string; rol: Rol }`; `type ResolverUsuario = (c: Context) => Promise<Usuario | null>`; `interface Deps { db: Db; resolverUsuario: ResolverUsuario; config: Config }`; `crearApp(deps: Deps): Hono`; `guardia(accion: Accion): MiddlewareHandler` (401 sin sesión, 403 sin permiso).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("matriz de permisos del spec", () => {
  expect(puede("diseno", "item.revisar")).toBe(true);
  expect(puede("ventas", "item.revisar")).toBe(false);
  expect(puede("coordinacion", "item.liberar")).toBe(true);
  expect(puede("gerencia", "item.liberar")).toBe(true);
  expect(puede("almacen", "stock.editar")).toBe(true);
  expect(puede("planta", "optimizado.registrar")).toBe(true);
  expect(puede("planta", "stock.editar")).toBe(false);
  expect(puede("ventas", "biblioteca.editar")).toBe(false);
});
test("ruta protegida sin sesión → 401", async () => expect((await app.request("/api/materiales")).status).toBe(401));
test("rol sin permiso → 403", async () => expect((await app.request("/api/materiales/m1/stock", { method: "PUT", headers: { "x-rol": "planta" }, body: "{}" })).status).toBe(403));
test("el registro público está deshabilitado", async () => expect((await app.request("/api/auth/sign-up/email", { method: "POST", body: "{}" })).status).toBeGreaterThanOrEqual(400));
```

(En pruebas, `resolverUsuario` lee el rol del encabezado `x-rol`.)

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/domain/permisos.test.ts src/api/auth.test.ts` → FAIL.
- [ ] **Step 3: Implementar** la matriz del spec (sección "Roles y permisos"); Better Auth con adaptador Drizzle, correo y contraseña, `emailAndPassword.disableSignUp: true`, campo adicional `rol`; `scripts/crear-usuario.ts` crea usuarios por invitación desde la línea de comandos.
- [ ] **Step 4: Ejecutar y ver que pasan.** Run: `bun test` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: permisos por rol y autenticación por invitación"`
- [ ] **Step 6: Puerta de revisión de la Parte A.** Pedir a Codex la revisión de `git diff <commit-inicial>..HEAD` con `docs/superpowers/review-prompt.md`. Corregir los hallazgos y commitear antes de seguir.

---

## Parte B: API

### Task 6: Materiales, stock e importación CSV

**Files:**
- Create: `src/api/rutas/materiales.ts`, `src/domain/csv-materiales.ts`
- Modify: `src/api/app.ts`
- Test: `src/api/rutas/materiales.test.ts`, `src/domain/csv-materiales.test.ts`

**Interfaces:**
- Consumes: `guardia`, `Deps` (tarea 5); tabla `material` (tarea 2).
- Produces: `GET /api/materiales`; `POST /api/materiales` y `PATCH /api/materiales/:id` (acción `stock.editar`); `PUT /api/materiales/:id/stock` con `{ color: string | null; cantidad: number }`, que hace upsert en `stock` y fija `actualizadoEn = ahora`; `POST /api/materiales/importar` con el CSV como texto; `parsearCsvMateriales(texto: string): { validos: MaterialNuevo[]; errores: { fila: number; mensaje: string }[] }` con columnas `nombre,tipo,unidadCompra,unidadConsumo,factorConversion,merma`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("almacén registra 5 planchas Negro y 10 Griss; cada color guarda su fecha", async () => { /* dos PUT con color → 200; dos filas en stock; actualizadoEn ≈ ahora */ });
test("factorConversion 0 → 400", async () => expect(res.status).toBe(400));
test("merma 1.5 → 400", async () => expect(res.status).toBe(400));
test("CSV: una fila inválida no impide importar las válidas", () => {
  const r = parsearCsvMateriales("nombre,tipo,unidadCompra,unidadConsumo,factorConversion,merma\nMelamina Haya,tablero,plancha,m2,4,0.1\nMalo,tubo,barra,m,0,0\n");
  expect(r.validos.length).toBe(1);
  expect(r.errores).toEqual([{ fila: 3, mensaje: expect.stringContaining("factorConversion") }]);
});
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/api/rutas/materiales.test.ts src/domain/csv-materiales.test.ts` → FAIL.
- [ ] **Step 3: Implementar** con esquemas Zod (`factorConversion > 0`, `merma` entre 0 y 1).
- [ ] **Step 4: Ejecutar y ver que pasan.** Mismo comando → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: API de materiales, stock e importación CSV"`

### Task 7: Biblioteca de modelos

**Files:**
- Create: `src/api/rutas/modelos.ts`
- Modify: `src/api/app.ts`
- Test: `src/api/rutas/modelos.test.ts`

**Interfaces:**
- Consumes: `guardia` (acción `biblioteca.editar`), tablas `modelo`, `versionModelo`, `pieza`, `accesorioModelo`.
- Produces: `GET /api/modelos` (filtros `nivel`, `categoria`, búsqueda por texto sin distinguir tildes); `POST /api/modelos`; `GET /api/modelos/:id` (incluye versiones); `POST /api/modelos/:id/versiones` (crea la versión `borrador` número siguiente; `fuente` por defecto `manual`); `PUT /api/versiones/:id/despiece` con `{ piezas: PiezaEntrada[]; accesorios: AccesorioEntrada[] }`, solo si la versión está en `borrador`; `POST /api/versiones/:id/validar` (fija `validada`, `validadaPor`, `validadaEn`; una versión validada ya no se edita, y si se quiere cambiar se crea otra versión).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("diseño crea un modelo y una versión en borrador", async () => { /* 201; numero === 1; estado "borrador" */ });
test("editar el despiece de una versión validada → 409", async () => expect(res.status).toBe(409));
test("validar sin piezas → 400", async () => expect(res.status).toBe(400));
test("ventas no puede editar la biblioteca → 403", async () => expect(res.status).toBe(403));
test("la búsqueda 'armario' encuentra 'Armario docente' y 'ARMARIO'", async () => expect(nombres).toEqual(["Armario docente", "ARMARIO"]));
test("la búsqueda ignora tildes: 'banca' encuentra 'Bánca'", async () => expect(nombres).toContain("Bánca"));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/api/rutas/modelos.test.ts` → FAIL.
- [ ] **Step 3: Implementar** las rutas con Zod. La búsqueda normaliza tildes en la aplicación (SQLite no las ignora por sí solo).
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: API de biblioteca de modelos con versiones inmutables"`

### Task 8: Archivos (planos y fotos)

**Files:**
- Create: `src/api/archivos.ts`, `src/api/rutas/archivos.ts`
- Modify: `src/api/app.ts` (agrega `almacen` a `Deps`)
- Test: `src/api/rutas/archivos.test.ts`

**Interfaces:**
- Produces: `interface AlmacenArchivos { urlSubida(clave: string, tipo: string): Promise<{ url: string; metodo: "PUT" | "POST" }>; urlLectura(clave: string): Promise<string> }`; implementaciones `almacenBlob()`, `almacenLocal(dir: string)` y `almacenFalso()`; `POST /api/archivos/subida` con `{ nombre, tipo, tamanoBytes }` devuelve la URL de subida y crea el registro; `GET /api/archivos/:id/url` devuelve una URL de lectura temporal. `TIPOS_PERMITIDOS = ["application/pdf","image/jpeg","image/png","image/webp"]`; `TAMANO_MAXIMO = 25 * 1024 * 1024`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("acepta un PDF de 3 MB", async () => expect(res.status).toBe(200));
test("rechaza un .exe", async () => expect(res.status).toBe(415));
test("rechaza un PDF de 40 MB", async () => expect(res.status).toBe(413));
test("sin sesión → 401", async () => expect(res.status).toBe(401));
test("la clave generada no contiene el nombre original sin sanear", () => expect(clave).not.toContain(".."));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/api/rutas/archivos.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** La API no recibe el archivo: devuelve una URL para que el navegador suba directo. La clave se genera con `crypto.randomUUID()` más la extensión permitida.
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: subida directa de planos y fotos con validación de tipo y tamaño"`

### Task 9: Checklist de norma y revisiones

**Files:**
- Create: `src/api/rutas/checklists.ts`
- Modify: `src/api/app.ts`
- Test: `src/api/rutas/checklists.test.ts`

**Interfaces:**
- Produces: `GET /api/checklists/:norma` (norma `minedu_ebr` o `expediente`; devuelve la versión vigente con sus puntos); `PUT /api/checklists/:norma` (acción `checklist.editar`; crea una versión nueva y marca vigente solo a esa); cada punto tiene `clave` estable que se conserva entre versiones cuando el punto se mantiene. `registrarRevision(db, args: { itemId: string; usuarioId: string; resultado: "conforme" | "observado"; observaciones: string; puntosMarcados: string[] }): Promise<void>` (función usada por la tarea 10).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("editar el checklist crea la versión 2 y deja una sola vigente", async () => { /* versiones 1 y 2; vigente solo la 2 */ });
test("un punto que se mantiene conserva su clave", async () => expect(v2.puntos[0].clave).toBe(v1.puntos[0].clave));
test("la revisión guarda las claves marcadas", async () => expect(rev.puntosMarcados).toEqual(["altura", "espesor"]));
test("una norma desconocida → 404", async () => expect(res.status).toBe(404));
test("solo diseño edita el checklist", async () => expect(res.status).toBe(403));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/api/rutas/checklists.test.ts` → FAIL.
- [ ] **Step 3: Implementar** con Zod; el sembrado inicial del checklist `minedu_ebr` queda vacío hasta que Diseño lo cargue (no se inventan puntos de la norma).
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: checklist de norma versionado y registro de revisiones"`

### Task 10: Proyectos, ítems y transiciones

**Files:**
- Create: `src/api/rutas/proyectos.ts`, `src/api/rutas/items.ts`
- Modify: `src/api/app.ts`
- Test: `src/api/rutas/proyectos.test.ts`, `src/api/rutas/items.test.ts`

**Interfaces:**
- Consumes: `aplicarTransicion` (tarea 3), `puede`, `guardia`, `registrarRevision` (tarea 9).
- Produces: `POST /api/proyectos`, `GET /api/proyectos`, `GET /api/proyectos/:id`; `POST /api/proyectos/:id/items` y `PATCH /api/items/:id` con `{ descripcion, cantidad, versionModeloId?, colores?, archivoFuenteId?, paginaFuente? }`; `POST /api/items/:id/transicion` con `{ hacia: EstadoItem; motivo?: string; observaciones?: string; puntosMarcados?: string[] }`; `GET /api/items/:id/historial` (cambios de estado con marca de tiempo y revisiones).

Reglas: al pasar a `aprobado_tecnico` se copia `versionModeloId` a `versionCongeladaId` (exige una versión `validada`); la ruta de transición registra siempre un `cambioEstadoItem`; si hay `observaciones` o `puntosMarcados` registra además una `revision`; solo con los permisos de `aplicarTransicion` según el rol.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("crear proyecto exige normaAplicable", async () => expect((await post({ ...proyecto, normaAplicable: undefined })).status).toBe(400));
test("cantidad 0, -1 y 2.5 se rechazan", async () => { for (const c of [0, -1, 2.5]) expect((await postItem({ cantidad: c })).status).toBe(400); });
test("aprobar congela la versión del modelo", async () => expect(item.versionCongeladaId).toBe(v1.id));
test("no se aprueba un ítem cuya versión está en borrador → 409", async () => expect(res.status).toBe(409));
test("editar o volver obsoleta la versión después no cambia el ítem aprobado", async () => {
  await marcarObsoleta(v1.id);
  expect((await getItem(item.id)).versionCongeladaId).toBe(v1.id);
});
test("cada transición guarda desde, hacia, usuario y fecha", async () => expect(historial[0]).toMatchObject({ desde: "por_revisar", hacia: "aprobado_tecnico" }));
test("reabrir sube la revisión a 2 y conserva el historial", async () => { expect(item.revision).toBe(2); expect(historial.length).toBe(2); });
test("devolver a observado sin motivo → 400", async () => expect(res.status).toBe(400));
test("ventas no puede aprobar → 403", async () => expect(res.status).toBe(403));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/api/rutas/proyectos.test.ts src/api/rutas/items.test.ts` → FAIL.
- [ ] **Step 3: Implementar** reutilizando `aplicarTransicion`; traducir `ErrorDominio` a 400/403/409 en un manejador común.
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: proyectos, ítems y transiciones con versión congelada"`

### Task 11: Requerimiento, optimizado, trabajo por área y WhatsApp

**Files:**
- Create: `src/api/rutas/requerimiento.ts`, `src/domain/whatsapp.ts`
- Modify: `src/api/app.ts`
- Test: `src/api/rutas/requerimiento.test.ts`, `src/domain/whatsapp.test.ts`

**Interfaces:**
- Consumes: `explotarMateriales`, `piezasPorArea` (tarea 4); `Config` (tarea 5).
- Produces: `GET /api/proyectos/:id/requerimiento` → `ResultadoExplosion`; `PUT /api/proyectos/:id/optimizado` con `{ materialId, color, cantidad, archivoId? }`, que responde `{ aviso }` usando `verificarOptimizado` (acción `optimizado.registrar`); `GET /api/proyectos/:id/trabajo?area=melamina|metal` (respeta `config.liberacionActiva`); `GET /api/proyectos/:id/resumen` con `{ itemsAprobados: number; itemsTotal: number; materialesConFaltante: number }`; `resumenWhatsApp(a: { proyecto: string; itemsAprobados: number; itemsTotal: number; faltantes: string[] }): string` y `enlaceWhatsApp(texto: string): string` (`https://wa.me/?text=` + texto codificado).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("el requerimiento usa la versión congelada del ítem", async () => { /* ítem aprobado v1; la v2 cambia el consumo; el resultado sigue con v1 */ });
test("un ítem observado no aparece en el requerimiento", async () => expect(res.lineas).toEqual([]));
test("planta registra el optimizado y manda sobre la estimación", async () => expect(linea.origenDato).toBe("optimizado"));
test("registrar menos planchas que el mínimo teórico devuelve aviso, no error", async () => { expect(res.status).toBe(200); expect((await res.json()).aviso).toBe("por_debajo_del_minimo"); });
test("almacén no puede registrar optimizado → 403", async () => expect(res.status).toBe(403));
test("con liberación inactiva, trabajo muestra aprobado_tecnico", async () => expect(trabajo.length).toBe(1));
test("con liberación activa, trabajo solo muestra liberado", async () => expect(trabajoActivo.length).toBe(0));
test("el resumen cuenta aprobados sobre el total", async () => expect(resumen).toMatchObject({ itemsAprobados: 1, itemsTotal: 3 }));
test("el enlace de WhatsApp codifica tildes y saltos de línea", () => expect(enlaceWhatsApp("Avance: 65 %\nÍtem M-01")).toBe("https://wa.me/?text=Avance%3A%2065%20%25%0A%C3%8Dtem%20M-01"));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/api/rutas/requerimiento.test.ts src/domain/whatsapp.test.ts` → FAIL.
- [ ] **Step 3: Implementar** cargando los ítems con su versión congelada y adaptándolos a `ItemCalculo`.
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: requerimiento de materiales, optimizado, trabajo por área y WhatsApp"`
### Task 11b: Listado de piezas a cortar y metros de canto

**Files:**
- Create: `src/domain/listado-corte.ts`
- Modify: `src/api/rutas/requerimiento.ts`
- Test: `src/domain/listado-corte.test.ts`, `src/api/rutas/requerimiento.test.ts`

**Interfaces:**
- Consumes: `ItemCalculo`, `ClaveColor` (tarea 4); ítems aprobados con su versión congelada (tarea 10).
- Produces: `type Canto = "delgado" | "grueso" | null`; `interface PiezaCorte { descripcion: string; materialId: string; claveColor: ClaveColor | null; largoMm: number; anchoMm: number; cantidadPorUnidad: number; respetarVeta: boolean; cantoL1: Canto; cantoL2: Canto; cantoA1: Canto; cantoA2: Canto }`; `interface ItemCorte { itemId: string; cantidad: number; colores: Partial<Record<ClaveColor, string>>; piezas: PiezaCorte[] }`; `interface FilaListado { cantidad: number; largoMm: number; anchoMm: number; respetarVeta: boolean; cantoL1: Canto; cantoL2: Canto; cantoA1: Canto; cantoA2: Canto; descripcion: string }`; `listadoCorte(items: ItemCorte[], materialId: string, color: string | null): FilaListado[]` (cantidad = cantidadPorUnidad × cantidad del ítem; agrupa piezas con las mismas medidas, veta y cantos); `metrosCanto(filas: FilaListado[]): { delgado: number; grueso: number }` (L1 y L2 miden el largo; A1 y A2, el ancho); `aCsv(filas: FilaListado[]): string` con la cabecera `cantidad,largo,ancho,respetarVeta,L1,L2,A1,A2,descripcion`; `GET /api/proyectos/:id/listado-corte?materialId=&color=&formato=json|csv`.

Adolfo teclea las piezas en SketchCut PRO (confirmado): el CSV genérico es su lista de referencia. Una plantilla de importación de SketchCut solo se agrega si Adolfo la pide.

- [ ] **Step 1: Escribir las pruebas que fallan** (con la cajonera de 21 unidades de los ejemplos de Planta)

```ts
test("techo 400×450 con canto grueso en los 4 lados: 21 unidades", () =>
  expect(listadoCorte([cajonera], "panela", "panela")).toContainEqual(
    expect.objectContaining({ cantidad: 21, largoMm: 400, anchoMm: 450, cantoL1: "grueso", cantoL2: "grueso", cantoA1: "grueso", cantoA2: "grueso" })));
test("2 laterales de 554×430 por unidad → 42 piezas", () => expect(fila(554, 430).cantidad).toBe(42));
test("6 laterales de cajón de 400×140 por unidad → 126 piezas", () => expect(fila(400, 140).cantidad).toBe(126));
test("piezas iguales de dos ítems se agrupan sumando", () => expect(fila(400, 450).cantidad).toBe(30));
test("un ítem observado no aparece en el listado", () => expect(listadoCorte([observado], "panela", "panela")).toEqual([]));
test("metros de canto grueso del techo: 2 × (0.4 + 0.45) × 21 = 35.7", () => expect(metrosCanto(soloTecho).grueso).toBeCloseTo(35.7));
test("canto delgado en L1 y L2 de 554×430 × 42 = 46.536 m", () => expect(metrosCanto(soloPatas).delgado).toBeCloseTo(46.536));
test("el CSV tiene la cabecera y una línea por fila agrupada", () => expect(aCsv(filas).split("\n").length).toBe(filas.length + 1));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/domain/listado-corte.test.ts` → FAIL.
- [ ] **Step 3: Implementar** las funciones puras y la ruta (con `formato=csv` responde `text/csv`).
- [ ] **Step 4: Ejecutar y ver que pasan.** Run: `bun test` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: listado de piezas a cortar y metros de canto"`
- [ ] **Step 6: Puerta de revisión de la Parte B.** Pedir a Codex la revisión de `git diff <fin-parte-A>..HEAD`. Corregir y commitear antes de seguir.

---

### Task 11c: Avance de fabricación, fecha de entrega e imágenes (API y dominio)

Decidido por el dueño el 2026-12-01 (spec sección 7b). Va antes de las pantallas de proyecto.

**Files:**
- Create: `src/domain/avance.ts`, `src/domain/avance.test.ts`, `src/api/rutas/avance.ts`, `src/api/rutas/avance.test.ts`
- Modify: `src/db/schema.ts` (tabla `avance_item`; `proyecto.fecha_despacho` (ya existe; es la fecha de entrega); `modelo.imagen_archivo_id`; `material.imagen_archivo_id`), `src/domain/permisos.ts` (`avance.registrar`: planta y coordinación), `src/api/rutas/modelos.ts` y `materiales.ts` (imagen), `src/api/rutas/proyectos.ts` (fecha de entrega), migración nueva.

**Interfaces:**
- `avanceItem(areas, estados)` → porcentaje 0–100; `avanceProyecto(items)` ponderado por cantidad y excluye ítems no aprobados; `tiempoRestante({items, fechaEntrega, ahora})` → `{horasRestantes, itemsSinEstimar, diasRestantes}`.
- `PUT /api/items/:id/avance/:area` `{estado, horasEstimadas?}`: solo ítems aprobados o liberados; rol planta o coordinación.
- `GET /api/proyectos/:id/avance` → general, por ítem (áreas, estado, horas, `faltan` con materiales y accesorios contra el stock) y tiempo.
- `PATCH /api/proyectos/:id` `{fechaDespacho}`; `PUT /api/modelos/:id/imagen` y `PUT /api/materiales/:id/imagen` `{archivoId}` (solo imágenes, no PDF); las listas devuelven `imagenUrl`.

- [ ] **Step 1: Pruebas que fallan** (dominio: 0 %, 50 %, 100 %; ponderado por cantidad; ítem por revisar no cuenta; horas solo de lo cargado y "sin estimar" del resto; API: planta marca, ventas 403, ítem por revisar 409, imagen PDF rechazada).
- [ ] **Step 2: Ejecutar y ver que fallan.**
- [ ] **Step 3: Implementar** (esquema + migración, dominio, rutas).
- [ ] **Step 4: Ejecutar y ver que pasan.**
- [ ] **Step 5: Commit** `git commit -m "feat: avance de fabricación, fecha de entrega e imágenes de modelos y materiales"`

### Task 13b: Subir imágenes y planos desde las pantallas

**Files:** `src/web/componentes/SubirArchivo.tsx` (+ prueba), cambios en `Modelo.tsx`, `Materiales.tsx`.

- Componente que pide la subida (`/api/archivos/subida`), sube el archivo directo a la URL devuelta, y devuelve el `archivoId`. Muestra el progreso y los errores en español (tipo no permitido, más de 25 MB).
- Modelo: foto referencial (Diseño) y plano de la versión en PDF o imagen. Material: foto (Almacén). Las fotos se ven en miniatura.

## Parte C: pantallas

### Task 12: Estructura del frontend, inicio de sesión y cliente de API

**Files:**
- Create: `src/web/main.tsx`, `src/web/App.tsx`, `src/web/api.ts`, `src/web/pages/Login.tsx`, `vite.config.ts`, `index.html`, `public/manifest.webmanifest`
- Test: `src/web/api.test.ts`, `src/web/App.test.tsx`

**Interfaces:**
- Produces: `api<T>(ruta: string, opciones?: RequestInit & { esquema?: ZodType<T> }): Promise<T>` (lanza `ErrorApi` con `status` y `mensaje` en español); `<App />` con rutas `/entrar`, `/modelos`, `/proyectos`, `/proyectos/:id`, `/proyectos/:id/items/:itemId`, `/materiales`, `/checklists`; menú que muestra solo lo que el rol puede usar; tras iniciar sesión vuelve a la ruta pedida originalmente.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("api lanza ErrorApi con el mensaje del servidor en un 403", async () => {
  await expect(api("/api/materiales")).rejects.toMatchObject({ status: 403 });
});
test("sin sesión, abrir /proyectos/p1 redirige a /entrar y recuerda el destino", () => {
  render(<App />, { ruta: "/proyectos/p1" });
  expect(location.pathname).toBe("/entrar"); expect(sessionStorage.getItem("destino")).toBe("/proyectos/p1");
});
test("el menú de ventas no muestra Materiales", () => expect(screen.queryByText("Materiales")).toBeNull());
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/web` → FAIL.
- [ ] **Step 3: Implementar** el shell con Vite, React Router, Tailwind y shadcn/ui; manifiesto PWA instalable (sin service worker de caché de datos).
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: estructura del frontend, login y cliente de API"`

### Task 13: Biblioteca de modelos y materiales (pantallas)

**Files:**
- Create: `src/web/pages/Modelos.tsx`, `src/web/pages/Modelo.tsx`, `src/web/pages/Materiales.tsx`, `src/web/pages/Checklists.tsx`
- Test: `src/web/pages/Modelos.test.tsx`, `src/web/pages/Materiales.test.tsx`

**Interfaces:**
- Consumes: `api` (tarea 12); rutas de las tareas 6, 7, 9.
- Produces: lista de modelos con filtros por nivel y categoría y búsqueda; editor de versión (piezas con área melamina/metal/tercero, accesorios, subir plano) con botón "Validar versión" visible solo para Diseño; tabla de stock por material y color (por ejemplo, 5 planchas negro, 10 Griss, 3 Rovere), editable por Almacén, con aviso de stock vencido; importación CSV de materiales; edición del checklist por norma.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("el filtro por nivel deja solo los modelos de ese nivel", async () => expect(screen.getAllByRole("row").length).toBe(2));
test("una versión validada no muestra campos editables", () => expect(screen.queryByRole("button", { name: "Guardar despiece" })).toBeNull());
test("stock de hace más de 30 días muestra 'Desactualizado'", () => expect(screen.getByText("Desactualizado")).toBeInTheDocument());
test("stock sin dato muestra 'Sin dato', no 0", () => expect(screen.getByText("Sin dato")).toBeInTheDocument());
test("la importación CSV muestra las filas con error", async () => expect(await screen.findByText(/fila 3/i)).toBeInTheDocument());
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/web/pages/Modelos.test.tsx src/web/pages/Materiales.test.tsx` → FAIL.
- [ ] **Step 3: Implementar** las páginas con tablas responsivas; en celular las tablas se muestran como tarjetas.
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: pantallas de biblioteca, materiales y checklist"`

### Task 14: Proyecto, ítems y ficha del ítem (pantalla dividida)

**Files:**
- Create: `src/web/pages/Proyectos.tsx`, `src/web/pages/Proyecto.tsx`, `src/web/pages/Item.tsx`, `src/web/componentes/VisorPlano.tsx`
- Test: `src/web/pages/Proyecto.test.tsx`, `src/web/pages/Item.test.tsx`

**Interfaces:**
- Consumes: rutas de las tareas 8, 9, 10.
- Produces: formulario de proyecto (con norma aplicable); tabla de ítems con su estado y alta manual (descripción, cantidad, modelo, colores del ítem, archivo fuente y página); ficha del ítem en dos columnas, con la foto referencial del modelo y las fotos de sus accesorios y el avance por área (izquierda `VisorPlano` con zoom para PDF e imagen; derecha despiece de una unidad y del lote, checklist de la norma, historial y acciones Observar, Aprobar, Liberar, Reabrir según rol y estado). En celular las columnas se apilan.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("el formulario no deja guardar un ítem con cantidad 0", async () => expect(await screen.findByText("La cantidad debe ser un entero mayor que 0")).toBeInTheDocument());
test("diseño ve Aprobar; ventas no", () => { expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull(); });
test("Observar y Reabrir piden motivo antes de enviar", async () => expect(screen.getByLabelText("Motivo")).toBeRequired());
test("el despiece del lote es cantidad × cantidad por unidad", () => expect(screen.getByText("80")).toBeInTheDocument());
test("un ítem sin modelo enlazado no puede aprobarse", () => expect(screen.getByRole("button", { name: "Aprobar" })).toBeDisabled());
test("el visor muestra un PDF y una imagen sin error", () => { /* renderiza ambos tipos */ });
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/web/pages/Proyecto.test.tsx src/web/pages/Item.test.tsx` → FAIL.
- [ ] **Step 3: Implementar.** El visor usa `<iframe>`/`<embed>` para PDF o `<img>` con zoom y desplazamiento; sube archivos directo con la URL de la tarea 8.
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: pantallas de proyecto e ítem con plano y despiece"`

### Task 15: Requerimiento, trabajo por área y resumen

**Files:**
- Create: `src/web/pages/Requerimiento.tsx`, `src/web/pages/TrabajoArea.tsx`, `src/web/componentes/Resumen.tsx`
- Test: `src/web/pages/Requerimiento.test.tsx`

**Interfaces:**
- Consumes: rutas de la tarea 11.
- Produces: tabla de requerimiento por material y color (necesidad, origen "estimado" u "optimizado", stock, faltante en rojo, avisos); formulario para que Planta registre el optimizado (con el PDF del resultado adjunto y el aviso que devuelve la API); lista de pedidos a terceros; vista de trabajo por área (melamina o metal); tarjetas de resumen con "ítems aprobados", "materiales con faltante", "avance de fabricación" y "entrega" (fecha comprometida, días y horas estimadas con "Sin estimar" donde falte el dato), todas encendidas; en Trabajo por área, Planta y Coordinación marcan el estado Pendiente / En proceso / Terminado por ítem y área, con su avance por ítem y general; botones "Compartir por WhatsApp" y "Descargar listado de piezas (CSV)" por material y color.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("faltante positivo se muestra en rojo", () => expect(screen.getByText("3.25")).toHaveClass("text-red-600"));
test("stock sin dato muestra 'Sin dato' y no un faltante", () => expect(screen.getByText("Sin dato")).toBeInTheDocument());
test("el origen 'optimizado' se distingue de 'estimado'", () => expect(screen.getByText("Optimizado")).toBeInTheDocument());
test("el avance del ítem y el general se calculan y se actualizan al marcar el área", async () => { /* marcar melamina Terminado en un ítem de dos áreas → 50 % */ });
test("las horas sin dato muestran 'Sin estimar', no 0", () => expect(screen.getByText("Sin estimar")).toBeTruthy());
test("el botón de WhatsApp abre un enlace wa.me con el resumen", () => expect(link.href).toMatch(/^https:\/\/wa\.me\/\?text=/));
test("un optimizado 'muy_ajustado' muestra el aviso junto a la cantidad", () => expect(screen.getByText(/aprovechamiento muy ajustado/i)).toBeInTheDocument());
test("el botón de listado descarga el CSV del material y color elegidos", () => expect(boton.getAttribute("href")).toContain("formato=csv"));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/web/pages/Requerimiento.test.tsx` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: requerimiento, trabajo por área y resumen del proyecto"`
- [ ] **Step 6: Puerta de revisión de la Parte C.** Pedir a Codex la revisión de `git diff <fin-parte-B>..HEAD`. Corregir y commitear.

---

## Parte D: carga, despliegue y aceptación

### Task 16: Propuesta de despiece con Gemini (script de una sola vez)

No es una función de la aplicación: es un script que prepara borradores para que Diseño los confirme.

**Files:**
- Create: `scripts/propuesta-despiece.ts`, `scripts/cargar-propuesta.ts`, `src/domain/propuesta.ts`
- Test: `src/domain/propuesta.test.ts`, `fixtures/propuesta-mesa.json`

**Interfaces:**
- Consumes: tablas `modelo`, `versionModelo`, `pieza`, `accesorioModelo` (tarea 2).
- Produces: `PropuestaDespieceSchema` (Zod): `{ nombreModelo: string; categoria: string; piezas: { nombre: string; area: "melamina"|"metal"|"tercero"; materialSugerido: string; consumoPorUnidad: number | null; largoMm: number|null; anchoMm: number|null; espesorMm: number|null }[]; accesorios: { descripcion: string; cantidad: number }[]; dudas: string[] }`; `validarPropuesta(json: unknown): PropuestaDespiece`; `cargarPropuesta(db: Db, p: PropuestaDespiece, codigo: string): Promise<{ versionId: string }>` (crea la versión en `borrador` con `fuente = "propuesta_ia"`; nunca la valida); el script `propuesta-despiece.ts <pdf> <página>` llama a Gemini y escribe el JSON en `datos/propuestas/` (carpeta ignorada por git).

Reglas: el script exige el indicador `--confirmo-envio`, porque los planos son documentos de clientes y la capa gratuita de Google AI Studio puede usar lo enviado para mejorar sus productos; la clave va en `GEMINI_API_KEY`, nunca en el repositorio. Lo que la IA no puede leer va en `dudas`, no se inventa.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
test("acepta una propuesta válida de la mesa M-A1", () => expect(validarPropuesta(fixtureMesa).piezas.length).toBeGreaterThan(0));
test("rechaza una pieza con área desconocida", () => expect(() => validarPropuesta({ ...fixtureMesa, piezas: [{ ...p, area: "madera" }] })).toThrow());
test("cargarPropuesta crea la versión como borrador de fuente propuesta_ia", async () => expect(v).toMatchObject({ estado: "borrador", fuente: "propuesta_ia" }));
test("cargarPropuesta nunca deja la versión validada", async () => expect(v.validadaPor).toBeNull());
test("el script se niega a enviar sin --confirmo-envio", async () => expect(salida.codigo).toBe(1));
```

- [ ] **Step 2: Ejecutar y ver que fallan.** Run: `bun test src/domain/propuesta.test.ts` → FAIL.
- [ ] **Step 3: Implementar** el esquema, la carga y el script (PDF como entrada nativa de la API de Gemini, respuesta en JSON validada con Zod). Las pruebas usan el fixture, sin red.
- [ ] **Step 4: Ejecutar y ver que pasan.** → PASS.
- [ ] **Step 5: Ejecutar con la OP real** (acción del dueño del proyecto, con su clave y su visto bueno): `bun scripts/propuesta-despiece.ts OP_164.pdf <página> --confirmo-envio` para cada uno de los ~5 modelos piloto, y `bun scripts/cargar-propuesta.ts <json> <código>`. Diseño revisa y valida cada versión en la pantalla de la tarea 13.
- [ ] **Step 6: Commit** `git commit -m "feat: script de propuesta de despiece con confirmación humana"`

### Task 17: Despliegue en Vercel con Turso

**Files:**
- Create: `api/index.ts`, `vercel.json`, `scripts/migrar.ts`, `docs/despliegue.md`
- Test: `api/index.test.ts`

**Interfaces:**
- Consumes: `crearApp`, `crearDb`, `almacenBlob`, `Config`.
- Produces: `leerConfig(env: Record<string, string | undefined>): Config` (en `src/api/app.ts`); la función Vercel `api/index.ts`, que exporta por defecto `handler: (req: Request) => Promise<Response>` construido con `crearApp`; `bun scripts/migrar.ts`, que aplica las migraciones a la base indicada por `TURSO_DATABASE_URL`.

Variables de entorno: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `BETTER_AUTH_SECRET`, `BLOB_READ_WRITE_TOKEN`, `LIBERACION_ACTIVA` (por defecto `false`), `STOCK_VIGENTE_DIAS` (por defecto `30`).

- [ ] **Step 1: Escribir la prueba que falla**

```ts
test("la entrada de Vercel responde /api/salud", async () => expect((await handler(new Request("http://x/api/salud"))).status).toBe(200));
test("LIBERACION_ACTIVA ausente equivale a false", () => expect(leerConfig({}).liberacionActiva).toBe(false));
```

- [ ] **Step 2: Ejecutar y ver que falla.** Run: `bun test api/index.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `api/index.ts`, `vercel.json` (reescribe `/api/*` a la función y sirve `dist` como estático con retorno a `index.html`) y `docs/despliegue.md` con los pasos del dueño: crear la base en Turso, crear los tokens, cargar las variables en Vercel, conectar el repositorio de GitHub.
- [ ] **Step 4: Ejecutar y ver que pasa.** Run: `bun test` → PASS.
- [ ] **Step 5: Despliegue de prueba** (acción del dueño del proyecto). Comprobación: `curl https://<preview>.vercel.app/api/salud` devuelve `{"ok":true}`; el primer usuario se crea con `bun scripts/crear-usuario.ts` apuntando a Turso, y el inicio de sesión funciona desde un celular.
- [ ] **Step 6: Commit** `git commit -m "feat: despliegue en Vercel con Turso"`

### Task 18: Aceptación del piloto

**Files:**
- Create: `docs/piloto/acta-aceptacion.md`, `docs/piloto/medicion-tiempo-revision.md`

**Interfaces:**
- Consumes: todo lo anterior. Produce el acta con la decisión de seguir, ajustar o detener.

- [ ] **Step 1: Medir la línea base antes de usar el sistema.** En `medicion-tiempo-revision.md`, anotar cuánto tarda hoy Diseño en revisar un ítem de una OP (tiempo de reloj y número de idas y vueltas), en al menos 3 ítems.
- [ ] **Step 2: Cargar la OP Z0100-164** como dato de prueba (13 ítems, fecha de despacho 2/12/2026, por lo que no es control en vivo): crear el proyecto con su norma aplicable, cargar los ítems con los colores de la Ficha de colores, enlazar los ~5 modelos piloto y revisar cada ítem en la plataforma.
- [ ] **Step 3: Comprobar los cinco criterios del spec** y anotar el resultado de cada uno en `acta-aceptacion.md`:
  1. Diseño revisa y aprueba los ítems del proyecto real dentro de la plataforma, sin imprimirlos.
  2. La lista de accesorios que calcula la plataforma coincide con lo que Almacén entrega, y la estimación de tableros y tubos queda dentro de un margen que Planta acepte frente a lo optimizado.
  3. Adolfo y Osmary confirman que la asignación melamina y metal derivada del despiece es correcta.
  4. Una observación de Diseño queda registrada, se corrige el archivo y se vuelve a revisar sin perder el historial.
  5. El tiempo de revisión por ítem, medido con las marcas de tiempo del sistema, es menor que la línea base.
- [ ] **Step 3b: Comprobar también los resultados de `docs/piloto/resultados-del-piloto.md`** (13 resultados con responsable y forma de comprobarlo, y las condiciones antes de usar datos reales de clientes). El acta cita su estado.
- [ ] **Step 4: Commit** `git commit -m "docs: acta de aceptación del piloto"`
- [ ] **Step 5: Puerta de revisión de la Parte D.** Pedir a Codex la revisión final de `git diff <fin-parte-C>..HEAD` y del conjunto. Corregir y commitear.
