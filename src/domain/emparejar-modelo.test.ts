import { test, expect } from "bun:test";
import { emparejarModelo, type ModeloBiblioteca } from "./emparejar-modelo";

const m = (codigo: string, nombre: string, versionId: string | null = `v-${codigo}`): ModeloBiblioteca => ({ modeloId: `m-${codigo}`, versionId, codigo, nombre });
const BIBLIOTECA = [
  m("MES-CPU-650", "Mesa de melamina con parantes metálicos, porta CPU y porta teclado 65×65×80"),
  m("ESC-DOC", "Escritorio para docente de melamina 120×60×80 con 2 cajones"),
  m("SIL-DOC-PRISMA", "Silla para docente, modelo Prisma (asiento 50 cm)"),
  m("SIL-EST-PRISMA", "Silla para alumno, modelo Prisma (asiento 45 cm)"),
  m("TAB-RESP", "Taburete con respaldar movible y nivelable"),
  m("MES-CPU-1000", "Mesa de melamina 100×50×80 con divisiones para CPU y teclado"),
];

const OP = {
  mesa650: "MESAS DE MELAMINE DE 18mm 65x65x80 CON PARANTES METALICOS (A) METAL MELAMINA 18MM CON PORTA CPU Y PORTA TECLADO",
  escritorio: "ESCRITORIO PARA DOCENTES DE MELAMINA DE 18mm 120X60x80 CON 02 CAJONES",
  sillaDocente: "SILLA PARA DOCENTES (MODELO PRISMA)",
  sillaAlumno: "SILLA DE POLIPROPILENO PARA ALUMNOS (MODELO PRISMA)",
  taburete: "TABURETE CON RESPALDAR MOVIBLE Y NIVELABLE D=0.40, H=0.50; 0.75",
  mesa1000: "MESAS DE MELAMINA DE 18mm 100x50x80 CON DIVISIONES PARA CPU Y TECLADO",
};

test("cada descripción de la OP real se empareja con su modelo de la biblioteca", () => {
  expect(emparejarModelo(OP.mesa650, BIBLIOTECA)?.modeloId).toBe("m-MES-CPU-650");
  expect(emparejarModelo(OP.escritorio, BIBLIOTECA)?.modeloId).toBe("m-ESC-DOC");
  expect(emparejarModelo(OP.sillaDocente, BIBLIOTECA)?.modeloId).toBe("m-SIL-DOC-PRISMA");
  expect(emparejarModelo(OP.sillaAlumno, BIBLIOTECA)?.modeloId).toBe("m-SIL-EST-PRISMA");
  expect(emparejarModelo(OP.taburete, BIBLIOTECA)?.modeloId).toBe("m-TAB-RESP");
  expect(emparejarModelo(OP.mesa1000, BIBLIOTECA)?.modeloId).toBe("m-MES-CPU-1000");
});

test("la misma mesa con otra medida NO se empareja con el modelo de otra medida", () => {
  const r = emparejarModelo("MESAS DE MELAMINA DE 18mm 90x50x80 CON DIVISIONES PARA CPU Y TECLADO", BIBLIOTECA);
  expect(r === null || r.confianza !== "alta").toBe(true);
  expect(r?.modeloId).not.toBe("m-MES-CPU-1000");
});

test("lo que no se parece a nada de la biblioteca no se empareja", () => {
  expect(emparejarModelo("ANAQUEL METALICO CON DIVISIONES HORIZONTALES CADA 0.50 CM (4 niveles)", BIBLIOTECA)).toBeNull();
  expect(emparejarModelo("ESTANTE DE MELAMINA 1.20x60x2.10", BIBLIOTECA)).toBeNull();
});

test("un acierto con las medidas iguales es de confianza alta", () => {
  expect(emparejarModelo(OP.mesa1000, BIBLIOTECA)?.confianza).toBe("alta");
  expect(emparejarModelo(OP.escritorio, BIBLIOTECA)?.confianza).toBe("alta");
});

test("una silla de docente no se confunde con la de alumno (aunque se parezcan)", () => {
  expect(emparejarModelo(OP.sillaDocente, BIBLIOTECA)?.modeloId).not.toBe("m-SIL-EST-PRISMA");
  expect(emparejarModelo(OP.sillaAlumno, BIBLIOTECA)?.modeloId).not.toBe("m-SIL-DOC-PRISMA");
});

test("devuelve la versión validada del modelo; si no tiene, la versión queda en null", () => {
  const r = emparejarModelo(OP.taburete, [m("TAB-RESP", "Taburete con respaldar movible y nivelable", null)]);
  expect(r).toMatchObject({ modeloId: "m-TAB-RESP", versionId: null });
});

test("una biblioteca vacía no empareja nada", () => {
  expect(emparejarModelo(OP.escritorio, [])).toBeNull();
});

test("ignora mayúsculas, tildes, plurales, 'melamine' y el símbolo ×", () => {
  const r = emparejarModelo("Escritorio para Docentes de Melamine 120 X 60 X 80 con 2 cajones", BIBLIOTECA);
  expect(r?.modeloId).toBe("m-ESC-DOC");
});

test("no empareja un ítem con un modelo de otro tipo de mueble aunque comparta palabras y medidas", () => {
  // (Con CPU o teclado, la norma del Minedu llama «escritorio para computadora» a la mesa: ese caso sí puede emparejar.)
  const biblioteca = [{ ...m("ESC-100", "Escritorio de melamina 100x50x80 con 3 divisiones"), categoria: "escritorio" }];
  expect(emparejarModelo("MESA DE MELAMINA 100x50x80 CON 3 DIVISIONES", biblioteca)).toBeNull();
  expect(emparejarModelo("ESCRITORIO DE MELAMINA 100x50x80 CON DIVISIONES PARA CPU Y TECLADO", biblioteca)?.modeloId).toBe("m-ESC-100");
});

test("el anaquel metálico de la OP real no se empareja con ninguna mesa de la biblioteca", () => {
  expect(emparejarModelo("ANAQUEL METALICO CON DIVISIONES HORIZONTALES CADA 0.50 CM (4 niveles) (B) METALICO CON BANDEJAS DE METALICA 80X50X1.80", BIBLIOTECA)).toBeNull();
});

test("usa la categoría real del modelo, no solo las palabras de su nombre", () => {
  // El nombre no dice «escritorio»: sin la categoría parecería una mesa más.
  const biblioteca = [{ ...m("MOD-7", "Modelo estándar 100x50x80 melamina"), categoria: "escritorio" }];
  expect(emparejarModelo("MESA DE MELAMINA 100x50x80", biblioteca)).toBeNull();
  expect(emparejarModelo("ESCRITORIO DE MELAMINA 100x50x80", biblioteca)?.modeloId).toBe("m-MOD-7");
});
