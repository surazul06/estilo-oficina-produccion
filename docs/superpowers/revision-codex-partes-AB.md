# Revisión de Codex: partes A y B

Rango a revisar: `56db6e0..c86a11f` (rama `feat/piloto`). Cubre las tareas 1 a 11b del plan y la carga de los 6 ítems de la OP.

## Cómo pedirla

1. Clona el repositorio y entra en la rama:
   ```bash
   git clone estilo-oficina-produccion.bundle estilo-oficina-produccion
   cd estilo-oficina-produccion && git checkout feat/piloto
   bun install && bun test
   ```
2. En el panel de Codex, pega este mensaje:

   > Revisa el diff `git diff 56db6e0..c86a11f` de este repositorio siguiendo `docs/superpowers/review-prompt.md`. El spec está en `docs/superpowers/specs/2026-11-30-plataforma-produccion-piloto-design.md` y las restricciones globales en `docs/superpowers/plans/2026-11-30-plataforma-produccion-piloto.md`. Ignora los archivos generados (`src/db/migraciones/meta/*`, `bun.lock`). Lista solo defectos reales, con archivo y línea.

3. Lo que Codex encuentre se anota como un hallazgo por línea y se corrige con una prueba que falle antes, igual que en la revisión anterior.

## Estado conocido (para no repetir)

Ya hubo una revisión independiente y se corrigió: optimizado desactualizado, resumen de WhatsApp sin stock, colores con otra mayúscula y concurrencia en aprobaciones. Quedan abiertos a propósito: la carrera entre guardar el despiece y validar, y cuatro hallazgos menores (ver `.superpowers/sdd/*/progress.md`, líneas `Final:`).
