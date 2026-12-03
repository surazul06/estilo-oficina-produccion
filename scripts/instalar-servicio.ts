// Uso (en la Mac): bun run instalar-servicio   →   el servidor arranca solo al iniciar sesión y el respaldo corre todos los días a las 20:30.
// Para quitarlo: bun run instalar-servicio quitar
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { plistRespaldo, plistServidor } from "../src/servicio-mac";

if (process.platform !== "darwin") { console.error("Este comando es solo para macOS."); process.exit(1); }

const agentes = join(homedir(), "Library", "LaunchAgents");
const logs = join(homedir(), "Library", "Logs", "EstiloOficina");
const dominio = `gui/${process.getuid!()}`;
const servicios = [
  { etiqueta: "pe.estilooficina.servidor", contenido: (d: Parameters<typeof plistServidor>[0]) => plistServidor(d) },
  { etiqueta: "pe.estilooficina.respaldo", contenido: (d: Parameters<typeof plistServidor>[0]) => plistRespaldo({ ...d, hora: 20, minuto: 30 }) },
];
const lanzar = (...args: string[]) => Bun.spawnSync(["launchctl", ...args], { stdout: "pipe", stderr: "pipe" });

const quitar = process.argv[2] === "quitar";
mkdirSync(agentes, { recursive: true });
mkdirSync(logs, { recursive: true });

for (const s of servicios) {
  const archivo = join(agentes, `${s.etiqueta}.plist`);
  lanzar("bootout", `${dominio}/${s.etiqueta}`); // si ya estaba instalado, se reemplaza
  if (quitar) { rmSync(archivo, { force: true }); console.log(`Quitado: ${s.etiqueta}`); continue; }
  writeFileSync(archivo, s.contenido({ bun: process.execPath, proyecto: resolve("."), logs }));
  const r = lanzar("bootstrap", dominio, archivo);
  if (r.exitCode !== 0) { console.error(`No se pudo activar ${s.etiqueta}: ${r.stderr.toString().trim()}`); process.exit(1); }
  console.log(`Activado: ${s.etiqueta}`);
}
if (!quitar) console.log(`\nListo. El servidor ya está encendido. Registros en: ${logs}`);
