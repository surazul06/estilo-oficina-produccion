// Carga inicial del piloto: los ítems 1 a 6 de la OP Z0100-164 (CETPRO Guadalupe).
// Todo se carga como BORRADOR con fuente "propuesta_ia": lo que se lee con certeza de los planos y,
// en `pendientes`, lo que Diseño o Planta deben completar. No se inventan medidas ni metros de tubo.
import type { Hono } from "hono";

export interface ModeloSemilla {
  codigo: string; nombre: string; categoria: string;
  piezas: object[]; accesorios: { material: keyof typeof MATERIALES; cantidadPorUnidad: number; area: "melamina" | "metal"; claveColor?: string }[];
  pendientes: string[];
}

export const MATERIALES = {
  melamina18: { nombre: "Melamina 18 mm", tipo: "tablero", espesorMm: 18, unidadCompra: "plancha", unidadConsumo: "m2", factorConversion: 5.246, merma: 0, planchaLargoMm: 2440, planchaAnchoMm: 2150 },
  regatonPvc: { nombre: "Regatón de PVC", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
  regatonPolipropileno: { nombre: "Regatón de polipropileno", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
  jaladorInox: { nombre: "Jalador de acero inoxidable en C 100 mm", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
  chapaSeguridad: { nombre: "Chapa de seguridad con 2 llaves", tipo: "accesorio", unidadCompra: "unidad", unidadConsumo: "unidad", factorConversion: 1 },
} as const;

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

/** `app` debe resolver el rol desde el encabezado x-rol (como la app de pruebas o el script de carga). */
export async function cargarPilotoOp164(app: Hono<any>, opciones: { sinProyecto?: boolean } = {}): Promise<{ proyectoId: string; modelos: Record<string, string> }> {
  const existentes = await (await app.request("/api/modelos", { headers: DISENO })).json() as { codigo: string }[];
  if (existentes.some((m) => MODELOS.some((s) => s.codigo === m.codigo))) throw new Error("Los modelos del piloto ya están cargados");

  const materialId: Record<string, string> = {};
  for (const [clave, datos] of Object.entries(MATERIALES)) materialId[clave] = (await pedir<{ id: string }>(app, "/api/materiales", ALMACEN, datos)).id;

  const versiones: Record<string, string> = {};
  for (const m of MODELOS) {
    const modelo = await pedir<{ id: string }>(app, "/api/modelos", DISENO, { codigo: m.codigo, nombre: m.nombre, categoria: m.categoria });
    const version = await pedir<{ id: string }>(app, `/api/modelos/${modelo.id}/versiones`, DISENO, {
      fuente: "propuesta_ia",
      notas: `Borrador propuesto desde los planos de la OP Z0100-164. Pendiente de completar y validar por Diseño:\n${m.pendientes.map((p) => `- ${p}`).join("\n")}`,
    });
    await pedir(app, `/api/versiones/${version.id}/despiece`, DISENO, {
      piezas: m.piezas.map((p: any) => ({ ...p, material: undefined, materialId: p.material ? materialId[p.material] : undefined })),
      accesorios: m.accesorios.map((a) => ({ materialId: materialId[a.material], cantidadPorUnidad: a.cantidadPorUnidad, area: a.area, claveColor: a.claveColor })),
    }, "PUT");
    versiones[m.codigo] = version.id;
  }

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
