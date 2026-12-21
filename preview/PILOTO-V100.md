# Estilo Oficina · piloto V10.0

21 de diciembre de 2026 · Entorno de pruebas · Administración

**Decisión técnica.** Habilitar la evaluación supervisada cuando Vercel confirme la réplica y la recuperación. El lanzamiento oficial requiere evidencia operativa, revisión técnica de la migración y autorización explícita. Las pruebas sintéticas no cuentan como aprobaciones del equipo.

## Cómo realizar el piloto

1. Entrar al equipo con la cuenta de Administración. Abrir **Inicio → Control del piloto**. En el menú también figura como **Validación**.
2. Revisar las incidencias de datos con el enlace a Revisión de datos. Resolver antes de iniciar las conformidades. Las diferencias entre movimientos y saldos se evalúan por separado de los avisos del Excel.
3. Trabajar un proyecto representativo y contrastarlo con los documentos originales. No crear órdenes ni pagos en el entorno oficial. Registrar solo referencias necesarias, sin datos sensibles en las notas.
4. Esperar la sincronización. Coordinar una pausa de edición para revisar el mismo corte. Cada guardado operativo abre un nuevo corte y conserva la evidencia del anterior en el historial. Los registros del piloto entre sí mantienen el corte.
5. Administración consigna el resultado de cada prueba y su evidencia. Una observación se corrige con una nueva revisión. Si dos usuarios intentan guardar sobre la misma versión, conservar la nota, cerrar el formulario, actualizar y contrastar antes de reintentar.
6. Descargar el acta JSON privada del corte revisado. Contiene datos económicos y el historial. Restringir su acceso a Administración. El acta nunca concede permiso de lanzamiento.

| Revisión | Evidencia que debe aportar el equipo |
| --- | --- |
| Almacén | Conteo físico por unidad, saldos reservados y retazos |
| Compras | Pedido, recepción parcial y final, comprobante y pago |
| Productos | Revisión de ficha y BOM usada en la orden |
| Producción y Planta | Tiempos, bloqueos, consumo y cierre de cada turno |
| Finanzas | Venta y costo netos documentados, por proyecto o por orden antigua sin proyecto |
| Celulares | Flujo completo y avisos en iPhone y Android físicos |
| Accesos | Permisos por área y conflicto entre dos cuentas reales |
| Recuperación | Restauración verificada en infraestructura independiente |

La conciliación compara el sistema menos el documento en soles, sin IGV. Si venta o costo difieren en un céntimo o más, el servidor registra observado. Se necesitan venta acordada y órdenes con costo, preparación cerrada y turnos terminados. Los adicionales se incluyen una vez. Confirmar que todas las órdenes correspondan al proyecto y que no falten costos indirectos. Sin proyectos cerrados el control financiero queda pendiente.

## Pruebas técnicas y límites

- Base de desarrollo d46c674. Referencia oficial ced04eb. Mantener los cambios en preview/ dentro de codex/almacen-v8-preview.
- Bun local ejecutó 110 pruebas y 595 comprobaciones. El subconjunto de compilación contiene 33 pruebas. Se verificaron la privacidad del acta, el rechazo a cambios directos de su historial, los conflictos y el aislamiento de V9.9.
- En Chromium se contrastó un caso sintético con venta de S/ 1 000 y costo registrado de S/ 500. Un documento de S/ 510 dio diferencia de −S/ 10. Al corregir el importe quedaron dos registros después de recargar. Se comprobó el acta descargada y la vista a 320 y 1440 px.
- Prueba con libSQL local, 103 materiales y una OP. Diez lotes de diez lecturas, unos 100 ms por lote de media. De diez revisiones sobre la misma versión se aceptó una y se rechazaron nueve por conflicto. Sin inconsistencias de claves externas. No representa la capacidad de Turso o Vercel con usuarios reales.
- Se reutiliza el cálculo de órdenes al refrescar alertas sin cambios de datos. La campana permite avisos opcionales con la página abierta en segundo plano. Registro del servicio probado en Chromium local. No hay caché de inventario en el servicio ni envío con la aplicación cerrada. La entrega depende del permiso del usuario y del navegador.
- El control de revisión es administrativo. El historial identifica a quien registra el resultado, sin sustituir la validación de los responsables de área. Los datos de ejemplo no se envían a la réplica remota.

## Aislamiento y reversión

La primera instalación lee una instantánea de V9.9. La V10.0 escribe en tablas eo100_, rc100_ y ext100_ dentro de la misma infraestructura de pruebas. Se conservan los servicios de identidad y adjuntos del entorno de prueba. Revisar el estado rc100 y la revisión del respaldo, el recuento de materiales, saldos y herramientas, las diferencias de movimientos y la recuperación de adjuntos en la compilación. Si falla, detener ediciones, conservar las copias privadas, volver al despliegue V9.9 para consulta y conciliar cualquier cambio posterior a la separación antes de retomar escrituras.

## Condiciones para una migración oficial futura

1. Verificar nuevamente la rama oficial, sus migraciones y la compatibilidad de cada módulo. Revisar tipos, unidades, perfiles, permisos y referencias de archivos. Preparar cambios específicos para el código oficial. Nunca promover esta rama de pruebas.
2. Cerrar las incidencias y revisar el acta del mismo corte con cada responsable. Repetir las pruebas con volumen y dispositivos de operación, incluyendo pérdida de red. Verificar seguridad y protección de datos.
3. Ensayar una copia independiente con adjuntos en una base vacía. Comprobar claves externas, inventario y reservas, compras y pagos, órdenes, turnos y costos por proyecto. Registrar duración, responsables y límites aceptables de interrupción y pérdida de datos.
4. Solo con autorización, acordar ventana de mantenimiento y congelar escrituras. Obtener respaldo final y comparar el ensayo con la nueva fuente. Detener el cambio ante cualquier diferencia sin justificar, fallos de permisos o recuperación fallida.
5. Mantener el sistema previo recuperable. Ante fallos, suspender escrituras, preservar los movimientos nuevos, restaurar versión y base compatibles en un entorno verificado y conciliar las diferencias antes de reabrir. No importar ejemplos, sesiones ni secretos del piloto.
