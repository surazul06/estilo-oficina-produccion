// Uso: bun run empacar   →   genera api/index.mjs, la función que ejecuta Vercel (todo en un solo archivo).
// Hay que volver a correrlo y subir el resultado cuando cambie el código de src/ o api/.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** Huella del código fuente: una prueba comprueba que el paquete subido corresponde a este código. */
export function huellaDelCodigo(raiz = "."): string {
  const archivos: string[] = [];
  const recorrer = (dir: string) => {
    for (const nombre of readdirSync(dir).sort()) {
      const ruta = join(dir, nombre);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (/\.(ts|sql|json)$/.test(nombre) && !/\.test\.ts$/.test(nombre) && !/\.d\.ts$/.test(nombre)) archivos.push(ruta);
    }
  };
  recorrer(join(raiz, "src"));
  archivos.push(join(raiz, "api/entrada.ts"));
  const h = createHash("sha256");
  for (const a of archivos.filter((x) => !x.includes("/web/") && !x.includes("/semillas/")).sort()) { h.update(a); h.update(readFileSync(a)); }
  return h.digest("hex").slice(0, 16);
}

if (import.meta.main) {
  const r = await Bun.build({
    entrypoints: ["api/entrada.ts"], outdir: "api", naming: "index.mjs", target: "node", format: "esm",
    // La huella viaja dentro del propio paquete: así la prueba comprueba lo que de verdad se publica.
    banner: `// huella: ${huellaDelCodigo()}`,
    // El módulo nativo de libSQL solo se usa en la computadora (archivos locales); la producción usa la variante web, que va dentro del paquete.
    external: ["libsql"],
  });
  if (!r.success) { for (const m of r.logs) console.error(m); process.exit(1); }
  console.log(`api/index.mjs listo (${Math.round(r.outputs[0]!.size / 1024)} KB).`);
}
