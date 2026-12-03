# Convenciones para cualquier agente (Claude, Codex, Gemini)

Plataforma de producción y despiece de Estilo Oficina. Spec y plan en `docs/superpowers/`.

## Comandos
- `bun test`: toda la suite. Debe quedar en verde antes de cada commit.
- `bun run dev`: servidor de desarrollo.
- `bun run servidor`: plataforma completa para una Mac de la oficina (ver `docs/servidor-propio.md`).

## Reglas
- `src/db/schema.ts` es la única fuente de los datos. Si cambia, se genera la migración.
- Los identificadores de dominio van en español (`itemProyecto`, `versionModelo`); los términos técnicos, en inglés.
- Toda lógica de negocio va en `src/domain` como funciones puras, con su prueba.
- El código trabaja con roles (`ventas`, `diseno`, `coordinacion`, `planta`, `almacen`, `gerencia`), nunca con nombres de personas.
- Primero la prueba, vista fallar; después el código mínimo.
- Nunca subir `.env`, claves ni la carpeta `datos/` (planos y documentos de clientes).
- Cada parte del plan termina con una revisión de Codex usando `docs/superpowers/review-prompt.md`.

## Pautas de trabajo (para Claude, Codex y Gemini)
Basadas en las observaciones de Andrej Karpathy sobre errores comunes de los modelos al programar (habilidad completa en `.claude/skills/karpathy-guidelines/SKILL.md`; origen: `multica-ai/andrej-karpathy-skills`, licencia MIT). Si chocan con una regla de arriba, manda la regla del proyecto.
- **Pensar antes de programar:** decir los supuestos, presentar las alternativas cuando hay más de una lectura y preguntar si algo no está claro, en vez de elegir en silencio.
- **Simplicidad primero:** el mínimo código que resuelve lo pedido; nada de funciones, abstracciones o configuración que no se pidieron.
- **Cambios quirúrgicos:** cada línea cambiada debe salir de lo que se pidió. No «mejorar» código vecino ni borrar lo que ya estaba muerto (se avisa). Sí se limpia lo que el propio cambio dejó sin uso.
- **Metas verificables:** convertir la tarea en una comprobación (prueba que falle y luego pase) y repetir hasta que se cumpla.
- **En las revisiones de Codex:** además de los defectos, señalar los cambios que no se explican por el pedido o que sobran por complejidad.
