# Resultados que dan por cumplido el piloto (OP Z0100-164)

- **Fecha:** 2026-12-04
- **Para qué sirve:** decir con hechos comprobables cuándo el piloto «funciona». Cada resultado tiene un responsable (por rol) y una forma de comprobarlo. Complementa los 5 criterios de éxito del spec (sección 10) y la Tarea 18 del plan.
- **Dato de prueba:** la OP Z0100-164 (CETPRO Guadalupe, 13 ítems). Su fecha de despacho (2/12/2026) ya pasó: sirve para probar el flujo, no como control de una entrega en vivo.

## Resultados

| N.º | Resultado | Cómo se comprueba | Responsable | Estado |
|---|---|---|---|---|
| 1 | Los **13 modelos** de la OP están **validados** (despiece completo) | En Modelos, los 13 aparecen con una versión «validada». Ninguno vacío | Diseño | Pendiente: 7 en borrador casi vacíos (LIBR-1, EST y BANCA-RED-300 sin piezas), 6 con pendientes |
| 2 | Cada ítem de la OP está **enlazado a su modelo validado** y **aprobado técnico** | Los 13 ítems en «Aprobado técnico», sin avisos de tipo de mueble | Diseño | Pendiente (depende de 1) |
| 3 | Los materiales y accesorios tienen **stock registrado y vigente** (menos de 30 días) | En Materiales ningún material usado dice «Sin dato» ni «Desactualizado» | Almacén | Pendiente |
| 4 | El **requerimiento de materiales** del proyecto se calcula y la lista de **accesorios coincide** con lo que Almacén entrega | Comparar la lista del sistema con la entrega real, ítem por ítem | Almacén | Pendiente |
| 5 | Tableros y tubos: la **estimación** queda dentro del margen que Planta acepta frente a lo optimizado | Planta registra el requerimiento optimizado y confirma el margen | Planta | Pendiente |
| 6 | La **asignación melamina / metal / terceros** de cada ítem es la correcta | Planta (melamina) y Metal confirman ítem por ítem en «Trabajo por área» | Planta | Pendiente |
| 7 | Los ítems están **liberados a Planta** | Los 13 ítems en «Liberado» (con la liberación activa) | Coordinación | Pendiente: la liberación está en espera por diseño |
| 8 | Planta **registra avance** por estación y se ve el avance general del proyecto | Al menos un ítem con avance anotado desde el celular o la tablet | Planta | Pendiente |
| 9 | Se **imprimen y usan las etiquetas** de piezas con QR, y el QR abre la pieza correcta | Escanear una etiqueta con un celular | Planta | Pendiente |
| 10 | Se **registra al menos un despacho** y el proyecto refleja lo entregado | Despacho cargado y «Entrega» actualizada | Coordinación | Pendiente |
| 11 | Una **observación** de Diseño queda en el historial, se corrige y se vuelve a revisar sin perder lo anterior | Historial del ítem con la observación y la nueva revisión | Diseño | Por demostrar con datos reales |
| 12 | El **tiempo de revisión por ítem** es menor que la línea base | Marcas de tiempo del sistema frente a la medición previa en `medicion-tiempo-revision.md` | Diseño | Falta la línea base |
| 13 | **Nadie imprime planos** para controlar el proyecto | Diseño y Planta lo confirman tras usarlo | Diseño y Planta | Por demostrar |

## Condiciones antes de usar datos reales de clientes

1. **Decidir dónde corre:** Vercel Pro (uso comercial) o la Mac de la oficina. Con Vercel Hobby solo se puede usar con datos de prueba.
2. **Cerrar el acceso abierto:** poner `ACCESO_ABIERTO=false` para que sin iniciar sesión no se vea nada (por defecto cualquiera con la dirección puede mirar planos y fotos).
3. **Respaldo:** en la Mac, comprobar que `bun run respaldo` genera copias y que se puede restaurar una.
4. **Claves del equipo:** cada persona con su cuenta y rol; sin cuentas compartidas.

## Cómo se cierra el piloto

- **Continuar:** los resultados 1 a 10 cumplidos y el 12 favorable.
- **Ajustar:** si faltan resultados por causas del sistema, se anotan como cambios y se repite la medición.
- **Detener:** si Diseño o Planta vuelven al papel. Se anota el motivo.

La decisión y su fecha se escriben en `docs/piloto/acta-aceptacion.md` (Tarea 18 del plan).
