const SIMULTANEAS = 3; // trabajos que corren a la vez

/** Hace `trabajo` con cada elemento, de a pocos a la vez. */
export async function enLotes<T>(elementos: T[], trabajo: (x: T) => Promise<void>): Promise<void> {
  const cola = [...elementos];
  await Promise.all(Array.from({ length: Math.min(SIMULTANEAS, cola.length) }, async () => {
    for (let x = cola.shift(); x !== undefined; x = cola.shift()) await trabajo(x);
  }));
}
