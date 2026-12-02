import { ErrorDominio } from "./errores";
import type { EstadoItem, RolSesion } from "./tipos";

interface Transicion {
  desde: EstadoItem[];
  hacia: EstadoItem;
  roles: RolSesion[];
  exigeMotivo: boolean;
  subeRevision: boolean;
}

const APROBADOS: EstadoItem[] = ["aprobado_tecnico", "liberado"];

const TRANSICIONES: Transicion[] = [
  { desde: ["por_revisar"], hacia: "observado", roles: ["diseno"], exigeMotivo: false, subeRevision: false },
  { desde: ["por_revisar"], hacia: "aprobado_tecnico", roles: ["diseno"], exigeMotivo: false, subeRevision: false },
  { desde: ["observado"], hacia: "por_revisar", roles: ["ventas", "diseno", "gerencia"], exigeMotivo: false, subeRevision: false },
  { desde: ["aprobado_tecnico"], hacia: "liberado", roles: ["coordinacion", "gerencia"], exigeMotivo: false, subeRevision: false },
  { desde: ["liberado"], hacia: "aprobado_tecnico", roles: ["coordinacion", "gerencia"], exigeMotivo: true, subeRevision: false },
  { desde: APROBADOS, hacia: "observado", roles: ["diseno"], exigeMotivo: true, subeRevision: false },
  { desde: APROBADOS, hacia: "por_revisar", roles: ["ventas", "diseno", "gerencia"], exigeMotivo: true, subeRevision: true },
];

const buscar = (desde: EstadoItem, hacia: EstadoItem) =>
  TRANSICIONES.find((t) => t.hacia === hacia && t.desde.includes(desde));

/** El administrador hace cualquier transición que exista; las que no existen no las puede nadie. */
const rolPuede = (t: Transicion, rol: RolSesion) => rol === "admin" || t.roles.includes(rol);

export function transicionPermitida(desde: EstadoItem, hacia: EstadoItem, rol: RolSesion): boolean {
  const t = buscar(desde, hacia);
  return t ? rolPuede(t, rol) : false;
}

export function aplicarTransicion(
  item: { estado: EstadoItem; revision: number },
  hacia: EstadoItem,
  rol: RolSesion,
  motivo?: string,
): { estado: EstadoItem; revision: number } {
  const t = buscar(item.estado, hacia);
  if (!t) throw new ErrorDominio(`No se puede pasar de ${item.estado} a ${hacia}`, "conflicto");
  if (!rolPuede(t, rol)) throw new ErrorDominio(`El rol ${rol} no puede pasar de ${item.estado} a ${hacia}`, "prohibido");
  if (t.exigeMotivo && !motivo?.trim()) throw new ErrorDominio("Este cambio exige un motivo escrito", "invalido");
  return { estado: hacia, revision: t.subeRevision ? item.revision + 1 : item.revision };
}
