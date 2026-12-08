// Carga inicial del piloto: los ítems 1 a 6 de la OP Z0100-164 (CETPRO Guadalupe).
// Todo se carga como BORRADOR con fuente "propuesta_ia": lo que se lee con certeza de los planos y,
// en `pendientes`, lo que Diseño o Planta deben completar. No se inventan medidas ni metros de tubo.
import type { Hono } from "hono";

export interface ModeloSemilla {
  codigo: string; nombre: string; categoria: string;
  piezas: object[]; accesorios: { material: ClaveMaterial; cantidadPorUnidad: number; area: "melamina" | "metal"; claveColor?: string }[];
  pendientes: string[];
}

export const MATERIALES = {
  melamina18: { nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246, merma: 0, planchaLargoMm: 2440, planchaAnchoMm: 2150 },
  regatonPvc: { nombre: "Regatón de PVC", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
  regatonPolipropileno: { nombre: "Regatón de polipropileno", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
  jaladorInox: { nombre: "Jalador de acero inoxidable en C 100 mm", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
  chapaSeguridad: { nombre: "Chapa de seguridad con 2 llaves", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
} as const;

/** Materiales que solo necesitan los ítems 7 a 13 (el resto ya los trae MATERIALES). */
export const MATERIALES_FAMILIAS = {
  esquineroMetalico: { nombre: "Esquinero metálico", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
  pernoTuercaUnicromado: { nombre: "Perno con tuerca unicromado", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
} as const;
type ClaveMaterial = keyof typeof MATERIALES | keyof typeof MATERIALES_FAMILIAS;

const GRUESO_4 = { cantoL1: "grueso", cantoL2: "grueso", cantoA1: "grueso", cantoA2: "grueso" } as const;
const mel = (nombre: string, largoMm: number, anchoMm: number, extra: object = {}) =>
  ({ nombre, area: "melamina", material: "melamina18", largoMm, anchoMm, cantidadPorUnidad: 1, claveColor: "melamina", ...extra });
const tercero = (nombre: string) => ({ nombre, area: "tercero", cantidadPorUnidad: 1, claveColor: "asiento" });

export const MODELOS: ModeloSemilla[] = [
  {
    codigo: "MES-CPU-650", nombre: "Mesa de melamina con parantes metálicos, porta CPU y porta teclado 65×65×80", categoria: "mesa",
    piezas: [
      mel("Tablero superior", 650, 650, GRUESO_4),
      mel("Base porta CPU", 400, 275, { notas: "Medidas leídas de la vista planta 02 del plano." }),
    ],
    accesorios: [{ material: "regatonPvc", cantidadPorUnidad: 4, area: "metal", claveColor: "regaton" }],
    pendientes: [
      "Portateclado de melamina con correderas: medidas y número de correderas.",
      "Estructura tubular de 1\"×1\": metros de tubo por mesa. El texto del plano dice 1x1x2 mm y el dibujo dice 1x1x1.2 mm: confirmar el espesor.",
      "Ángulos de fijación y tornillos de cabeza plana: cantidades.",
      "Cantos de la base del porta CPU.",
    ],
  },
  {
    codigo: "ESC-DOC", nombre: "Escritorio para docente de melamina 120×60×80 con 2 cajones", categoria: "escritorio",
    piezas: [
      mel("Tablero", 1200, 600, GRUESO_4),
      mel("Frente de cajón", 360, 200, { cantidadPorUnidad: 2, notas: "Dos cajones de 200 mm de alto de frente por 360 mm de ancho (especificación 5 del plano)." }),
    ],
    accesorios: [
      { material: "jaladorInox", cantidadPorUnidad: 2, area: "melamina" },
      { material: "chapaSeguridad", cantidadPorUnidad: 1, area: "melamina" },
    ],
    pendientes: [
      "Panel lateral izquierdo, panel divisor y laterales de cajonera: medidas.",
      "Faldón posterior (H 400, retrocedido 40 mm del borde posterior): ancho.",
      "Laterales, fondo y trasero de cada cajón: medidas.",
      "Deslizadores (patines) y tapatornillos autoadhesivos: cantidades.",
      "Cantos de los paneles (el plano dice 'tapacanto de PVC en cantos visibles' sin espesor).",
    ],
  },
  {
    codigo: "SIL-DOC-PRISMA", nombre: "Silla para docente, modelo Prisma (asiento 50 cm)", categoria: "silla",
    piezas: [tercero("Asiento de polipropileno (tercero)"), tercero("Respaldar de polipropileno (tercero)")],
    accesorios: [{ material: "regatonPolipropileno", cantidadPorUnidad: 4, area: "metal", claveColor: "regaton" }],
    pendientes: [
      "Base de metal que fabrica Estilo Oficina: tubo redondo Ø1\" y tubo elíptico, metros por silla (Planta/Metal).",
      "Tornillos autorroscantes de fijación del asiento y el respaldar: cantidad.",
      "Confirmar con Planta que asiento y respaldar son dos piezas separadas del tercero.",
    ],
  },
  {
    codigo: "SIL-EST-PRISMA", nombre: "Silla para alumno, modelo Prisma (asiento 45 cm)", categoria: "silla",
    piezas: [tercero("Asiento de polipropileno (tercero)"), tercero("Respaldar de polipropileno (tercero)")],
    accesorios: [{ material: "regatonPolipropileno", cantidadPorUnidad: 4, area: "metal", claveColor: "regaton" }],
    pendientes: [
      "Base de metal: metros de tubo por silla. Es igual a la de docente salvo la altura (450 en vez de 500).",
      "Tornillos autorroscantes: cantidad.",
    ],
  },
  {
    codigo: "TAB-RESP", nombre: "Taburete con respaldar movible y nivelable", categoria: "taburete",
    piezas: [tercero("Taburete completo, de tercero (estructura cromada, asiento de espuma con cuero sintético, ruedas)")],
    accesorios: [],
    pendientes: ["Confirmar con Planta quién lo fabrica y qué incluye. La OP lo pide con D=0.40, H=0.50; 0.75."],
  },
  {
    codigo: "MES-CPU-1000", nombre: "Mesa de melamina 100×50×80 con divisiones para CPU y teclado", categoria: "mesa",
    piezas: [mel("Tablero superior", 1000, 500, GRUESO_4)],
    accesorios: [],
    pendientes: [
      "Portateclado con correderas y nicho para CPU: medidas. La geometría completa del plano no se pudo leer con certeza.",
      "Laterales y divisiones de melamina: medidas.",
      "Deslizadores y tapatornillos autoadhesivos: cantidades.",
    ],
  },
];

/**
 * Ítems 7 a 13 de la OP Z0100-164. Solo se carga lo que la ficha dice con certeza; el resto va en `pendientes`.
 * Las fichas de libreros, estante y banca no listan piezas, así que esos modelos quedan sin piezas hasta que Diseño las defina.
 */
export const MODELOS_FAMILIAS: ModeloSemilla[] = [
  {
    codigo: "ANAQ-MET-800", nombre: "Anaquel metálico 80x50x1.80 con 4 bandejas", categoria: "anaquel",
    piezas: [],
    accesorios: [
      { material: "regatonPvc", cantidadPorUnidad: 4, area: "metal", claveColor: "regaton" },
      { material: "esquineroMetalico", cantidadPorUnidad: 8, area: "metal" },
      { material: "pernoTuercaUnicromado", cantidadPorUnidad: 56, area: "metal" },
    ],
    pendientes: [
      "Largo de los 4 ángulos de 1½\"×1½\"×2 mm LAC: la ficha dice 2.10 m de alto pero la OP y el dibujo dicen 1.80 m.",
      "4 bandejas de 0.80×0.50 m de 0.8 mm LAF con viga: espesor, plegado y sección y largo de la viga.",
      "Tubo, ángulo y platina: largo de cada tramo (Planta).",
      "Confirmar 8 esquineros y 56 pernos con tuerca: la ficha de la estantería (ítem 12) repite los mismos números con más ángulos y bandejas.",
      "Pintura electrostática al horno: cantidad por unidad.",
    ],
  },
  {
    codigo: "LIBR-1", nombre: "Librero de melamina con divisiones 1.60x40x2.10", categoria: "librero",
    piezas: [],
    accesorios: [],
    pendientes: [
      "Laterales, techo, piso, zócalo integrado (50 mm), respaldo y repisas: medidas de cada pieza.",
      "La OP dice 5 divisiones horizontales y el dibujo muestra 3 niveles (660, 670 y 670 mm) con una división vertical: confirmar.",
      "Cantos: 3 mm hacia el exterior; el resto no se indica.",
      "Cornifix dobles, tornillos Spax 4×50, deslizadores y tapatornillos autoadhesivos: cantidades.",
    ],
  },
  {
    codigo: "M-A2", nombre: "Mesa de melamina para el personal 60×80×80 con base tubular", categoria: "mesa",
    piezas: [mel("Tablero superior", 800, 600, GRUESO_4)],
    accesorios: [],
    pendientes: [
      "Estructura tubular de 2\"×2\"×1.2 mm y bastidores internos: metros por mesa (Planta).",
      "Ángulos de fijación 1\"×1\"×2\" de 1.2 mm, tornillos de cabeza plana 4×20 y regatones antideslizantes: cantidad por mesa.",
      "Misma familia que M-A1: puede ser un solo modelo base con otra medida.",
    ],
  },
  {
    codigo: "BANCA-RED-300", nombre: "Banca redonda metálica con asiento de madera D=0.30 H=0.80 regulable", categoria: "banca",
    piezas: [],
    accesorios: [],
    pendientes: [
      "Asiento de madera cachimbo de 30 mm, D=300: ¿lo hace Estilo Oficina o es de un tercero? (Coordinación). Según eso se carga como pieza propia o de tercero.",
      "Tubo de 1\", plancha de 4\"×4\"×3 mm, vástago con rosca de 1\" y platina de 1/8\": largos (Planta).",
      "Rango de regulación en altura: la OP dice H=0.80 regulable, sin rango.",
      "Soldadura, pintura y tornillos: cantidad por banca.",
    ],
  },
  {
    codigo: "M-A1", nombre: "Mesa de melamina 100×200×75 con base y parantes metálicos", categoria: "mesa",
    piezas: [mel("Tablero superior", 2000, 1000, GRUESO_4)],
    accesorios: [],
    pendientes: [
      "Estructura tubular de 2\"×2\"×1.2 mm y bastidores internos: metros por mesa (Planta).",
      "Ángulos de fijación, tornillos de cabeza plana y regatones: cantidad por mesa.",
      "Con 2 m de largo, Planta debe confirmar que el tablero va en una sola pieza y con qué veta.",
    ],
  },
  {
    codigo: "ESTANT-MET-1500", nombre: "Estantería metálica 1.50x40x2.10 con 5 niveles de bandejas", categoria: "estante",
    piezas: [],
    accesorios: [
      { material: "regatonPvc", cantidadPorUnidad: 6, area: "metal", claveColor: "regaton" },
      { material: "esquineroMetalico", cantidadPorUnidad: 8, area: "metal" },
      { material: "pernoTuercaUnicromado", cantidadPorUnidad: 56, area: "metal" },
    ],
    pendientes: [
      "10 bandejas de 0.75×0.40 m de 0.8 mm LAF con viga (2 por nivel): espesor, plegado y viga.",
      "6 ángulos de 1½\"×1½\"×2 mm LAC de 2.10 m: confirmar largo y cantidad de tramos (Planta).",
      "Confirmar 8 esquineros y 56 pernos con tuerca (idénticos al anaquel, con más ángulos y bandejas).",
      "Pintura electrostática al horno: cantidad por unidad.",
    ],
  },
  {
    codigo: "EST", nombre: "Estante de melamina 1.20x60x2.10", categoria: "estante",
    piezas: [],
    accesorios: [],
    pendientes: [
      "Laterales, techo, piso, zócalo integrado (50 mm), friso (120 mm), respaldo y repisas: medidas de cada pieza.",
      "Repisas distribuidas en «L/5»: confirmar si son 5 espacios iguales y cuántas repisas son.",
      "Cantos de cada pieza (3 mm hacia el exterior).",
      "Cornifix dobles, tornillos Spax 4×50, deslizadores y tapatornillos autoadhesivos: cantidades.",
      "Misma familia que LIBR-1: puede ser un solo modelo base con otras medidas.",
    ],
  },
];

const COLORES_MELAMINA = { melamina: "Haya", canto: "Negro", regaton: "Negro" };
const COLORES_SILLA = { asiento: "Negro", metal: "RAL negro texturado", regaton: "Negro" };

export const ITEMS_OP164 = [
  { modelo: "MES-CPU-650", descripcion: "Mesas de melamine de 18 mm 65x65x80 con parantes metálicos, porta CPU y porta teclado", cantidad: 20, colores: { ...COLORES_MELAMINA, metal: "RAL negro texturado" } },
  { modelo: "ESC-DOC", descripcion: "Escritorio para docentes de melamine de 18 mm 120x60x80 con 02 cajones", cantidad: 11, colores: { ...COLORES_MELAMINA, metal: "Tirador negro" } },
  { modelo: "SIL-DOC-PRISMA", descripcion: "Silla para docentes (modelo Prisma)", cantidad: 10, colores: COLORES_SILLA },
  { modelo: "SIL-EST-PRISMA", descripcion: "Silla de polipropileno para alumnos (modelo Prisma)", cantidad: 62, colores: COLORES_SILLA },
  { modelo: "TAB-RESP", descripcion: "Taburete con respaldar movible y nivelable D=0.40, H=0.50; 0.75", cantidad: 1, colores: { asiento: "Negro", metal: "RAL aluminio", regaton: "Garruchas negras" } },
  { modelo: "MES-CPU-1000", descripcion: "Mesas de melamine de 18 mm 100x50x80 con divisiones para CPU y teclado", cantidad: 20, colores: COLORES_MELAMINA },
] as const;

const ALMACEN = { "x-rol": "almacen" }, DISENO = { "x-rol": "diseno" };
async function pedir<T>(app: Hono<any>, ruta: string, cabeceras: Record<string, string>, cuerpo: unknown, metodo = "POST"): Promise<T> {
  const res = await app.request(ruta, { method: metodo, headers: { "content-type": "application/json", ...cabeceras }, body: JSON.stringify(cuerpo) });
  const datos = await res.json();
  if (!res.ok) throw new Error(`${metodo} ${ruta} → ${res.status}: ${JSON.stringify(datos)}`);
  return datos as T;
}

/** Crea la versión 1 en borrador (fuente propuesta_ia, con los pendientes anotados) y le carga el despiece. Devuelve el id de la versión. */
async function crearVersion(app: Hono<any>, modeloId: string, m: ModeloSemilla, materialId: Record<string, string>): Promise<string> {
  const version = await pedir<{ id: string }>(app, `/api/modelos/${modeloId}/versiones`, DISENO, {
    fuente: "propuesta_ia",
    notas: `Borrador propuesto desde los planos de la OP Z0100-164. Pendiente de completar y validar por Diseño:\n${m.pendientes.map((p) => `- ${p}`).join("\n")}`,
  });
  await cargarDespiece(app, version.id, m, materialId);
  return version.id;
}

async function cargarDespiece(app: Hono<any>, versionId: string, m: ModeloSemilla, materialId: Record<string, string>): Promise<void> {
  await pedir(app, `/api/versiones/${versionId}/despiece`, DISENO, {
    piezas: m.piezas.map((p: any) => ({ ...p, material: undefined, materialId: p.material ? materialId[p.material] : undefined })),
    accesorios: m.accesorios.map((a) => ({ materialId: materialId[a.material], cantidadPorUnidad: a.cantidadPorUnidad, area: a.area, claveColor: a.claveColor })),
  }, "PUT");
}

async function crearModelo(app: Hono<any>, m: ModeloSemilla, materialId: Record<string, string>): Promise<string> {
  const modelo = await pedir<{ id: string }>(app, "/api/modelos", DISENO, { codigo: m.codigo, nombre: m.nombre, categoria: m.categoria });
  return crearVersion(app, modelo.id, m, materialId);
}

/** `app` debe resolver el rol desde el encabezado x-rol (como la app de pruebas o el script de carga). */
export async function cargarPilotoOp164(app: Hono<any>, opciones: { sinProyecto?: boolean } = {}): Promise<{ proyectoId: string; modelos: Record<string, string> }> {
  const existentes = await (await app.request("/api/modelos", { headers: DISENO })).json() as { codigo: string }[];
  if (existentes.some((m) => MODELOS.some((s) => s.codigo === m.codigo))) throw new Error("Los modelos del piloto ya están cargados");

  const materialId: Record<string, string> = {};
  for (const [clave, datos] of Object.entries(MATERIALES)) materialId[clave] = (await pedir<{ id: string }>(app, "/api/materiales", ALMACEN, datos)).id;

  const versiones: Record<string, string> = {};
  for (const m of MODELOS) versiones[m.codigo] = await crearModelo(app, m, materialId);

  // Con `sinProyecto` solo queda la biblioteca (materiales y modelos en borrador): el proyecto se importa después desde el PDF de la OP.
  if (opciones.sinProyecto) return { proyectoId: "", modelos: versiones };

  const proyecto = await pedir<{ id: string }>(app, "/api/proyectos", DISENO, {
    nombre: "CETPRO Guadalupe", cliente: "Consorcio Ejecutor A8", codigoOp: "Z0100-164",
    fechaInicio: "2026-11-06", fechaDespacho: "2026-12-02", normaAplicable: "minedu_ebr",
  });
  for (const i of ITEMS_OP164) {
    await pedir(app, `/api/proyectos/${proyecto.id}/items`, DISENO, { descripcion: i.descripcion, cantidad: i.cantidad, versionModeloId: versiones[i.modelo], colores: i.colores });
  }
  return { proyectoId: proyecto.id, modelos: versiones };
}

type ModeloEnBiblioteca = { id: string; codigo: string; versiones: { id: string; estado: string }[] };

/**
 * Carga los modelos de `lista` que falten, comparando uno por uno por su código, sin tocar los demás. Se puede repetir y retoma una carga
 * interrumpida: reutiliza los materiales que ya están (por nombre), crea solo los que faltan, y a un modelo que quedó sin versión o con
 * su borrador propuesto sin ninguna pieza le completa lo que falte. Un borrador que Diseño ya editó no se toca.
 * Devuelve código → id de versión de lo que cargó o completó.
 */
async function cargarLoQueFalta(app: Hono<any>, lista: readonly ModeloSemilla[], catalogo: Record<string, any>): Promise<Record<string, string>> {
  const modelos = await (await app.request("/api/modelos", { headers: DISENO })).json() as ModeloEnBiblioteca[];
  const trabajo: { m: ModeloSemilla; existente?: ModeloEnBiblioteca; versionVacia?: string }[] = [];
  for (const m of lista) {
    const existente = modelos.find((e) => e.codigo === m.codigo);
    if (!existente) { trabajo.push({ m }); continue; }
    if (existente.versiones.length === 0) { trabajo.push({ m, existente }); continue; }
    const primera = existente.versiones[0]!;
    if (m.piezas.length + m.accesorios.length === 0 || primera.estado !== "borrador") continue;
    const v = await (await app.request(`/api/versiones/${primera.id}`, { headers: DISENO })).json() as { fuente: string; piezas: unknown[]; accesorios: unknown[] };
    if (v.fuente === "propuesta_ia" && v.piezas.length === 0 && v.accesorios.length === 0) trabajo.push({ m, existente, versionVacia: primera.id });
  }
  if (!trabajo.length) return {};

  const usados = new Set(trabajo.flatMap(({ m }) => [...m.piezas.map((p: any) => p.material as string | undefined), ...m.accesorios.map((a) => a.material)]).filter((x): x is string => !!x));
  const existentes = await (await app.request("/api/materiales", { headers: ALMACEN })).json() as { id: string; nombre: string }[];
  const materialId: Record<string, string> = {};
  for (const clave of usados) {
    const datos = catalogo[clave];
    materialId[clave] = existentes.find((e) => e.nombre === datos.nombre)?.id ?? (await pedir<{ id: string }>(app, "/api/materiales", ALMACEN, datos)).id;
  }

  const versiones: Record<string, string> = {};
  for (const { m, existente, versionVacia } of trabajo) {
    if (versionVacia) { await cargarDespiece(app, versionVacia, m, materialId); versiones[m.codigo] = versionVacia; }
    else versiones[m.codigo] = existente ? await crearVersion(app, existente.id, m, materialId) : await crearModelo(app, m, materialId);
  }
  return versiones;
}

/** Los modelos de los ítems 7 a 13 que todavía no estén (ver `cargarLoQueFalta`). */
export const cargarModelosDeFamilias = (app: Hono<any>) => cargarLoQueFalta(app, MODELOS_FAMILIAS, { ...MATERIALES, ...MATERIALES_FAMILIAS });

/** Los 6 modelos base de los ítems 1 a 6 que todavía no estén (ver `cargarLoQueFalta`). */
export const cargarModelosBase = (app: Hono<any>) => cargarLoQueFalta(app, MODELOS, MATERIALES);

/** Lo que hace `bun run biblioteca`: los modelos base y los de las familias que falten, uno por uno por código. Se puede repetir. */
export async function cargarBibliotecaPiloto(app: Hono<any>): Promise<{ base: number; familias: number }> {
  const base = Object.keys(await cargarModelosBase(app)).length;
  return { base, familias: Object.keys(await cargarModelosDeFamilias(app)).length };
}
