import { test, expect } from "bun:test";
import { pendientesDe, type HechosPedido, type HechosProyecto } from "./pendientes";

const item = (o: Partial<HechosProyecto["items"][number]> = {}) => ({ id: "i1", estado: "aprobado_tecnico" as const, porcentaje: 0, cantidad: 10, despachadas: 0, ...o });
const proyecto = (o: Partial<HechosProyecto> = {}): HechosProyecto => ({
  id: "p1", nombre: "CETPRO", codigoOp: "Z0100-164", diasRestantes: 20, despachoCompleto: false, materialesConFaltante: 0, materialesSinDatoStock: 0, items: [item()], ...o,
});
const conf = { liberacionActiva: false };
const textos = (r: ReturnType<typeof pendientesDe>) => r.map((p) => p.texto);

test("Diseño ve los ítems por revisar, con cuántos son", () => {
  const r = pendientesDe("diseno", [proyecto({ items: [item({ estado: "por_revisar" }), item({ id: "i2", estado: "por_revisar" }), item({ id: "i3" })] })], conf);
  expect(textos(r)).toEqual(["2 ítems por revisar"]);
  expect(r[0]).toMatchObject({ proyectoId: "p1", tipo: "revisar" });
});

test("con un solo ítem el texto va en singular", () => {
  expect(textos(pendientesDe("diseno", [proyecto({ items: [item({ estado: "por_revisar" })] })], conf))).toEqual(["1 ítem por revisar"]);
});

test("Ventas ve los ítems observados que debe corregir y volver a enviar", () => {
  const r = pendientesDe("ventas", [proyecto({ items: [item({ estado: "observado" })] })], conf);
  expect(textos(r)).toEqual(["1 ítem observado: corregir y volver a enviar"]);
});

test("Coordinación ve ítems por liberar solo si la liberación está activa", () => {
  const p = proyecto({ items: [item(), item({ id: "i2" })] });
  expect(textos(pendientesDe("coordinacion", [p], { liberacionActiva: true }))).toContain("2 ítems aprobados esperan su liberación");
  expect(textos(pendientesDe("coordinacion", [p], conf)).some((t) => t.includes("liberación"))).toBe(false);
});

test("Coordinación ve las entregas vencidas (error) y las que vencen en 3 días o menos (aviso)", () => {
  const vencida = pendientesDe("coordinacion", [proyecto({ diasRestantes: -4 })], conf);
  expect(vencida).toMatchObject([{ tipo: "entrega", severidad: "error", texto: "Entrega vencida hace 4 días" }]);
  const proxima = pendientesDe("coordinacion", [proyecto({ diasRestantes: 2 })], conf);
  expect(proxima).toMatchObject([{ severidad: "aviso", texto: "Entrega en 2 días" }]);
  expect(pendientesDe("coordinacion", [proyecto({ diasRestantes: 10 })], conf)).toEqual([]);
  expect(pendientesDe("coordinacion", [proyecto({ diasRestantes: null })], conf)).toEqual([]);
});

test("una entrega que ya salió completa no se avisa, aunque la fecha haya pasado", () => {
  expect(pendientesDe("coordinacion", [proyecto({ diasRestantes: -4, despachoCompleto: true })], conf)).toEqual([]);
});

test("Planta ve lo aprobado que no ha empezado y lo que está en producción", () => {
  const p = proyecto({ items: [item({ porcentaje: 0 }), item({ id: "i2", porcentaje: 40 }), item({ id: "i3", porcentaje: 100 }), item({ id: "i4", estado: "por_revisar" })] });
  expect(textos(pendientesDe("planta", [p], conf))).toEqual(["1 ítem aprobado sin empezar", "1 ítem en producción"]);
});

test("Almacén ve materiales que faltan, stock por confirmar y lo terminado por despachar", () => {
  const p = proyecto({ materialesConFaltante: 2, materialesSinDatoStock: 1, items: [item({ porcentaje: 100, despachadas: 3 }), item({ id: "i2", porcentaje: 100, despachadas: 10 })] });
  const r = pendientesDe("almacen", [p], conf);
  expect(textos(r)).toEqual(["Faltan 2 materiales", "Confirmar el stock de 1 material", "1 ítem terminado por despachar"]);
  expect(r.map((x) => x.severidad)).toEqual(["error", "aviso", "aviso"]);
});

test("Gerencia, el administrador y el visor ven los pendientes de todos los roles", () => {
  const p = proyecto({ items: [item({ estado: "por_revisar" }), item({ id: "i2", estado: "observado" })], materialesConFaltante: 1 });
  for (const rol of ["gerencia", "admin", "visor"] as const) {
    const t = textos(pendientesDe(rol, [p], conf));
    expect(t).toContain("1 ítem por revisar");
    expect(t).toContain("1 ítem observado: corregir y volver a enviar");
    expect(t).toContain("Faltan 1 material");
  }
});

test("lo más urgente va primero y cada pendiente trae el proyecto al que pertenece", () => {
  const r = pendientesDe("gerencia", [proyecto({ id: "a", nombre: "Zeta", materialesConFaltante: 1 }), proyecto({ id: "b", nombre: "Alfa", diasRestantes: -1 })], conf);
  expect(r[0]!.severidad).toBe("error");
  expect(r.every((x) => x.proyectoId === "a" || x.proyectoId === "b")).toBe(true);
  const severidades = r.map((x) => x.severidad);
  expect([...severidades].sort((x, y) => ["error", "aviso", "info"].indexOf(x) - ["error", "aviso", "info"].indexOf(y))).toEqual(severidades);
});

test("un proyecto sin nada pendiente no aparece", () => {
  expect(pendientesDe("diseno", [proyecto()], conf)).toEqual([]);
});

// ---- Pedidos de Compras: grupo «Stock» (reposición, sin proyecto) y pedidos de proyecto ----
// Línea de 10: sin comprar, comprada del todo, o con las cantidades dadas.
const L = (comprado = 0, recibido = 0, pedidoQ = 10) => ({ pedido: pedidoQ, comprado, recibido });
const pedido = (o: Partial<HechosPedido> = {}): HechosPedido => ({ id: "ped1", proyectoId: null, proyecto: null, proyectoActivo: true, rolSolicitante: "almacen", lineas: [L()], ...o });

test("Compras ve las líneas por comprar: de reposición bajo Stock y de proyecto bajo su proyecto", () => {
  const r = pendientesDe("compras", [], conf, [
    pedido({ lineas: [L(), L(4), L(10)] }),
    pedido({ id: "ped2", proyectoId: "p1", proyecto: "CETPRO", rolSolicitante: "planta", lineas: [L()] }),
  ]);
  expect(r.map((x) => [x.proyectoId, x.proyecto, x.texto, x.pedidoId])).toEqual([
    [null, "Stock", "2 líneas por comprar", "ped1"],
    ["p1", "CETPRO", "1 línea por comprar", "ped2"],
  ]);
  expect(r[0]).toMatchObject({ tipo: "comprar" });
});

test("Almacén ve las líneas compradas por recibir y sus propios pedidos sin atender", () => {
  const r = pendientesDe("almacen", [], conf, [
    pedido({ lineas: [L(10), L(10, 4), L(10, 10)] }),
    pedido({ id: "ped2", lineas: [L(), L()] }),
    pedido({ id: "ped3", rolSolicitante: "planta", lineas: [L()] }),
  ]);
  expect(r.map((x) => [x.pedidoId, x.tipo, x.texto])).toEqual([
    ["ped1", "recibir", "2 líneas por recibir"],
    ["ped2", "pedido", "Tu pedido espera ser atendido por Compras"],
  ]);
  expect(r.every((x) => x.proyectoId === null && x.proyecto === "Stock")).toBe(true);
});

test("una línea comprada a medias y ya recibida en lo comprado: no hay nada por recibir y sí por comprar", () => {
  // pide 10, compró 6, recibió 6: Compras debe comprar 4 más; Almacén no tiene nada que recibir
  const p = [pedido({ lineas: [L(6, 6)] })];
  expect(pendientesDe("compras", [], conf, p).map((x) => x.texto)).toEqual(["1 línea por comprar"]);
  expect(pendientesDe("almacen", [], conf, p)).toEqual([]);
  // compró 6, recibió 2: ambos tienen algo pendiente
  const q = [pedido({ lineas: [L(6, 2)] })];
  expect(pendientesDe("compras", [], conf, q).map((x) => x.tipo)).toEqual(["comprar"]);
  expect(pendientesDe("almacen", [], conf, q).map((x) => x.tipo)).toEqual(["recibir"]);
});

test("en un proyecto archivado Almacén aún recibe lo comprado, pero ya no hay que comprar ni esperar la compra", () => {
  const p = [pedido({ proyectoId: "p1", proyecto: "Viejo", proyectoActivo: false, rolSolicitante: "almacen", lineas: [L(10, 4), L()] })];
  expect(pendientesDe("compras", [], conf, p)).toEqual([]);
  expect(pendientesDe("almacen", [], conf, p).map((x) => [x.tipo, x.proyecto, x.texto])).toEqual([["recibir", "Viejo", "1 línea por recibir"]]);
  expect(pendientesDe("almacen", [], conf, [pedido({ proyectoActivo: false })])).toEqual([]);
});

test("Planta ve sus propios pedidos sin atender, no los de otros ni los ya atendidos ni los vacíos", () => {
  const r = pendientesDe("planta", [], conf, [
    pedido({ id: "a", rolSolicitante: "planta", lineas: [L()] }),
    pedido({ id: "b", rolSolicitante: "planta", lineas: [L(3)] }),
    pedido({ id: "c", rolSolicitante: "almacen", lineas: [L()] }),
    pedido({ id: "d", rolSolicitante: "planta", lineas: [] }),
  ]);
  expect(r.map((x) => x.pedidoId)).toEqual(["a"]);
});

test("Ventas, Diseño, Coordinación y el visor no ven nada de Compras; Gerencia sí", () => {
  const p = [pedido({ lineas: [L(), L(10)] })];
  for (const rol of ["ventas", "diseno", "coordinacion"] as const) expect(pendientesDe(rol, [], conf, p)).toEqual([]);
  expect(pendientesDe("gerencia", [], conf, p).map((x) => x.tipo)).toEqual(["comprar", "recibir"]);
});

test("un pedido completamente recibido no deja pendientes", () => {
  expect(pendientesDe("compras", [], conf, [pedido({ lineas: [L(10, 10)] })])).toEqual([]);
  expect(pendientesDe("almacen", [], conf, [pedido({ lineas: [L(10, 10)] })])).toEqual([]);
});
