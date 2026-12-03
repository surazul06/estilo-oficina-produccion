import { test, expect } from "bun:test";
import { plistRespaldo, plistServidor } from "./servicio-mac";

const datos = { bun: "/Users/oficina/.bun/bin/bun", proyecto: "/Users/oficina/estilo-oficina-produccion", logs: "/Users/oficina/Library/Logs/EstiloOficina" };

test("el servidor arranca solo, se reinicia si se cae y corre desde la carpeta del proyecto", () => {
  const x = plistServidor(datos);
  expect(x).toContain("<string>pe.estilooficina.servidor</string>");
  expect(x).toContain("<string>/Users/oficina/.bun/bin/bun</string>");
  expect(x).toContain("<string>/Users/oficina/estilo-oficina-produccion/scripts/servidor.ts</string>");
  expect(x).toMatch(/<key>RunAtLoad<\/key>\s*<true\/>/);
  expect(x).toMatch(/<key>KeepAlive<\/key>\s*<true\/>/);
  expect(x).toContain("<key>WorkingDirectory</key>\n  <string>/Users/oficina/estilo-oficina-produccion</string>");
  expect(x).toContain("/Users/oficina/Library/Logs/EstiloOficina/servidor.log");
});

test("el respaldo corre todos los días a la hora pedida", () => {
  const x = plistRespaldo({ ...datos, hora: 20, minuto: 30 });
  expect(x).toContain("<string>pe.estilooficina.respaldo</string>");
  expect(x).toContain("<string>/Users/oficina/estilo-oficina-produccion/scripts/respaldo.ts</string>");
  expect(x).toMatch(/<key>Hour<\/key>\s*<integer>20<\/integer>/);
  expect(x).toMatch(/<key>Minute<\/key>\s*<integer>30<\/integer>/);
  expect(x).not.toContain("KeepAlive");
});

test("las rutas con caracteres especiales no rompen el XML", () => {
  const x = plistServidor({ ...datos, proyecto: "/Users/a&b/<x>" });
  expect(x).toContain("/Users/a&amp;b/&lt;x&gt;");
});
