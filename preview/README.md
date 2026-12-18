# Almacén V8.1 · evaluación en Vercel Preview

No promover ni fusionar la configuración de esta rama. La instalación y el servidor solo admiten el entorno Preview de la rama codex/almacen-v8-preview. El paquete original api/index.mjs solo se sustituye en la compilación temporal. El modo local conserva los ejemplos y el inventario del navegador sin enviar sus datos a la API. Las rutas de la API oficial permanecen bloqueadas.

## Preparación de pruebas

Usar exclusivamente variables sensibles de Preview limitadas a esta rama. Nunca reutilizar secretos oficiales ni incluirlos en Git.

- Crear una base independiente en Turso con nombre que empiece por eo-v81-, aplicar preview/server/schema.sql allí y asignar V81_TURSO_URL y V81_TURSO_TOKEN. El token debe limitarse a esa base.
- Asignar V81_BLOB_TOKEN del almacén privado eo-almacen-v81-pruebas. No conectar el almacén a producción. Por archivo se admiten 4 MB y por inventario 1,5 MB.
- Asignar V81_SERPER_KEY con cuota de prueba. Solo se consulta al pulsar Buscar. Se conservan enlaces de miniaturas referenciales que pueden caducar.
- Definir V81_USERS como arreglo JSON de objetos con id, role y hash. Cada persona genera una clave aleatoria de 32 bytes en hexadecimal y conserva la clave en un gestor de contraseñas. El administrador recibe solo el SHA-256 hexadecimal del texto de la clave. Los roles admin y editor pueden enviar la copia compartida completa. El editor utiliza las acciones de Almacén en pantalla. El rol consulta puede leer el conjunto completo y los adjuntos, sin grabar. No habilitar usuarios que requieran restricciones por campo. Retirar el hash y volver a desplegar para revocar acceso al nuevo despliegue. Cerrar también las vistas anteriores.
- Volver a desplegar en Preview. En Equipo comprobar la configuración e ingresar con la clave individual. No distribuir enlaces sin protección. Cerrar sesión al terminar. El acceso local a los ejemplos no equivale a identificarse en el equipo.

## Validación

Instalar con bun install --frozen-lockfile. Probar con bun test preview src/domain/semaforo-stock.test.ts. Compilar con bunx vite build --config preview/vite.config.ts. El instalador preview/prepare.mjs está reservado para la compilación remota.

El inventario compartido empieza vacío, separado del local. Importar el Excel desde una sesión de equipo. Se consulta la revisión cada 12 segundos. Si hay conflicto, descargar los cambios pendientes y revisar antes de recuperar la copia remota. No hay fusión automática. Los adjuntos se guardan aparte. La prueba no incluye migración de datos reales, permisos granulares de producción ni restauración integral. Se requiere otra revisión antes de una integración oficial.
