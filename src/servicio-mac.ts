// Archivos de arranque automático de macOS (launchd). Se instalan con `bun run instalar-servicio`.
interface Datos { bun: string; proyecto: string; logs: string }

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function plist(etiqueta: string, d: Datos, script: string, extra: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${etiqueta}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(d.bun)}</string>
    <string>${xml(`${d.proyecto}/scripts/${script}.ts`)}</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${xml(d.proyecto)}</string>
${extra}  <key>StandardOutPath</key>
  <string>${xml(`${d.logs}/${script}.log`)}</string>
  <key>StandardErrorPath</key>
  <string>${xml(`${d.logs}/${script}.log`)}</string>
</dict>
</plist>
`;
}

/** El servidor se enciende al iniciar sesión y se vuelve a levantar solo si se cae. */
export const plistServidor = (d: Datos) => plist("pe.estilooficina.servidor", d, "servidor", "  <key>RunAtLoad</key>\n  <true/>\n  <key>KeepAlive</key>\n  <true/>\n");

/** El respaldo corre una vez al día; si la Mac estaba dormida a esa hora, corre al despertar. */
export const plistRespaldo = (d: Datos & { hora: number; minuto: number }) =>
  plist("pe.estilooficina.respaldo", d, "respaldo", `  <key>StartCalendarInterval</key>\n  <dict>\n    <key>Hour</key>\n    <integer>${d.hora}</integer>\n    <key>Minute</key>\n    <integer>${d.minuto}</integer>\n  </dict>\n`);
