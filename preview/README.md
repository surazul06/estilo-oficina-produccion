# Almacén V8 · evaluación aislada

Rama derivada del PR 21. **No fusionar esta configuración de Vercel a main ni promover este despliegue.** El instalador acepta únicamente Preview de esta rama, sustituye la función por un 403 en el directorio temporal de compilación y deja intacto el paquete de producción en Git. La directiva connect-src bloquea solicitudes del navegador. No se deben configurar secretos aquí.

Las pantallas existentes de edición rápida y Compras se compilan con adaptadores locales. Inventario, pedidos, reservas, piezas y herramientas se guardan en este origen del navegador. Los archivos y fotos usan IndexedDB. No hay sesión de equipo, Serper, Turso ni Blob en esta prueba. Las existencias de ejemplo y las importadas se mantienen separadas. No subir libros, credenciales ni fotos al repositorio.

## Validación
- Instalar con `bun install --frozen-lockfile`. Probar con `bun test preview/v8.test.ts src/domain/semaforo-stock.test.ts`.
- Compilar con `bunx vite build --config preview/vite.config.ts`. Para probar localmente servir dist en localhost. No ejecutar prepare.mjs en el árbol local.
- Comprobar filtros, edición, importación, diferencias, QR, reservas y pedido. No procesar datos sensibles en un dispositivo compartido.

## Antes de una entrega oficial
Preparar otro PR con persistencia de servidor, validación de roles, migraciones revisadas, pruebas contra datos aislados y conciliación de compras. Mantener el contrato de API oficial. Sustituir los adaptadores de esta prueba y retirar su configuración de instalación.
