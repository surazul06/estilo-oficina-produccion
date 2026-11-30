# Convenciones para cualquier agente (Claude, Codex, Gemini)

Plataforma de producción y despiece de Estilo Oficina. Spec y plan en `docs/superpowers/`.

## Comandos
- `bun test`: toda la suite. Debe quedar en verde antes de cada commit.
- `bun run dev`: servidor de desarrollo.

## Reglas
- `src/db/schema.ts` es la única fuente de los datos. Si cambia, se genera la migración.
- Los identificadores de dominio van en español (`itemProyecto`, `versionModelo`); los términos técnicos, en inglés.
- Toda lógica de negocio va en `src/domain` como funciones puras, con su prueba.
- El código trabaja con roles (`ventas`, `diseno`, `coordinacion`, `planta`, `almacen`, `gerencia`), nunca con nombres de personas.
- Primero la prueba, vista fallar; después el código mínimo.
- Nunca subir `.env`, claves ni la carpeta `datos/` (planos y documentos de clientes).
- Cada parte del plan termina con una revisión de Codex usando `docs/superpowers/review-prompt.md`.
