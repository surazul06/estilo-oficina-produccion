# Auditoría funcional V9.9 · 21 de diciembre de 2026

**Dictamen para el piloto interno**. Apto para evaluación supervisada en Preview una vez completado el ensayo remoto de recuperación. Mantener bloqueada la promoción a producción. Este documento recoge pruebas locales previas al despliegue. Los registros de compilación de Vercel son la evidencia del ensayo remoto.

## Alcance y criterios de aceptación

- Gerencia → Rentabilidad. Solo Administración registra venta neta, costo presupuestado y gastos adicionales en soles, sin IGV. Cada corrección agrega una versión. El servidor comprueba autor, proyecto, importes y conservación del historial. Para órdenes antiguas sin proyecto se usa la propia orden como grupo.
- Se suman los costos registrados de órdenes y los adicionales una sola vez. La utilidad es venta menos costo, el margen es utilidad sobre venta y el desvío es costo menos presupuesto. Un desvío positivo indica sobrecosto. Sin cierre y costeo completos se pospone el resultado. Con venta cero se omite el porcentaje. El precio sugerido nunca sustituye la venta acordada. Revisar gastos compartidos y evitar duplicar conceptos ya costeados. Es un margen operativo según lo registrado.
- Gantt. Revisar uno, siete o catorce días, filtrar proyecto y recurso, abrir un turno y comprobarlo en Planta. La reprogramación permanece en Planta. El calendario permite desplazamiento horizontal interno en celular.
- Campana. Revisar bloqueos, retrasos, faltantes y observaciones. Compra y reposición son opcionales. Se recalcula con los datos y cada 30 segundos mientras la aplicación está abierta. Preferencias por usuario en el dispositivo y lecturas por sesión de pestaña. Si el navegador lo admite y se concede permiso, la página oculta puede avisar de novedades. El sistema operativo puede suspenderla. Sin envío con la aplicación cerrada, correo ni WhatsApp.
- Interfaz compartida. Verificar navegación, jerarquía de títulos, contrastes, focos, formularios y botones en el equipo real. Se conservan los flujos específicos de cada área.

## Evidencia local

| Control | Resultado |
| --- | --- |
| bun test | 109 pruebas correctas en 20 archivos, 583 comprobaciones |
| Compilación Preview con Vite | Correcta, subconjunto de 32 pruebas de servidor correcto |
| Recorrido Chromium con libSQL temporal | Importación de DICIEMBRE (1).xlsx, 103 materiales de catálogo, 78 herramientas, ficha, BOM, producción, turnos, costeo y gerencia. Servicios externos simulados |
| Caso financiero sintético | Venta de S/ 1 000, costo de S/ 488 y otros S/ 12. Utilidad de S/ 500 y margen de 50 %. Presupuesto conservado al recargar |
| Consulta | Acceso directo a Rentabilidad redirigido y costeo oculto del historial. Pruebas del servidor para permisos |
| Adaptación | Recorrido de módulos a 1440, 1100, 768, 390 y 320 px. Rentabilidad y Gantt a 1440 y 320 px, bandeja a 320 px. Sin desborde del documento en las vistas comprobadas |
| Rendimiento orientativo | 30 iteraciones locales tras 3 de calentamiento, 1 orden y 103 materiales. P95 de lectura 24,40 ms y de alertas 2,32 ms. Sin violaciones de claves externas |

## Aislamiento, recuperación y controles pendientes

Solo se modifica preview/ en codex/almacen-v8-preview, con base c671ec4. La base y el almacén privado son los de pruebas. Las tablas eo99_, rc99_ y ext99_ separan la nueva réplica de V9.8 dentro de esa infraestructura. La copia inicial no sincroniza cambios posteriores entre versiones. Al desplegar verificar en el registro la revisión de réplica, cero diferencias y recuperación correcta con igual revisión. Confirmar el estado 9.9 y el rechazo de lecturas anónimas.

Si falla un control, detener la captura, conservar la copia privada de V9.9 y volver a la URL previa de V9.8 para consulta. Antes de retomar escrituras conciliar manualmente los cambios posteriores a la bifurcación. No sobrescribir V9.8 ni promover esta rama.

Para liberar, contrastar un proyecto cerrado con Administración, verificar permisos con usuarios del piloto, probar avisos y accesibilidad en iOS y Android físicos y medir concurrencia con volumen representativo. Validar copia fuera del entorno y restauración independiente. Esta auditoría funcional no cubre una prueba de intrusión ni certifica cumplimiento contable. Preparar la migración oficial por separado con revisión y autorización.
