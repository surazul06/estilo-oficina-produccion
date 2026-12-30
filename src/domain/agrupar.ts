/** Junta las filas que comparten clave, en su orden. Evita recorrer toda la lista una vez por cada registro. */
export function agrupar<T>(filas: T[], clave: (f: T) => string): Map<string, T[]> {
  const grupos = new Map<string, T[]>();
  for (const f of filas) {
    const g = grupos.get(clave(f));
    if (g) g.push(f); else grupos.set(clave(f), [f]);
  }
  return grupos;
}
