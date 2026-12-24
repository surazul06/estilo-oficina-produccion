# Publicar el piloto como plataforma oficial

La producción del piloto está **apagada**. Nada de esto cambia la app oficial hasta que se hagan todos los pasos y se apruebe la publicación.

## Ensayo antes de publicar
La rama `claude/project-thread-vlyev2` compila el piloto en una vista previa. Necesita las mismas variables de la sección 2, sin `EO_PILOTO_PRODUCCION` ni `V81_SERPER_KEY` obligatorias, en el entorno Preview y limitadas a esa rama, con una base y un almacén propios del ensayo. Sin ellas la pantalla se publica, pero no se puede entrar.

## 1. Crear lo propio de producción
- Una base Turso nueva y vacía. No usar la de pruebas ni la de la app oficial.
- Un almacén Vercel Blob nuevo y **privado**.

## 2. Variables en Vercel (solo entorno Production, como «Sensitive»)
| Variable | Valor |
| --- | --- |
| `EO_PILOTO_PRODUCCION` | `si` (es el interruptor) |
| `V81_TURSO_URL` / `V81_TURSO_TOKEN` | la base nueva |
| `V81_BLOB_TOKEN` | el almacén nuevo |
| `V81_USERS` | lista `[{"id":"…","role":"admin|editor|consulta","hash":"…"}]` con la huella de cada persona |
| `EO113_BACKUP_KEY` | 64 caracteres hexadecimales al azar (`openssl rand -hex 32`); guardar una copia fuera de Vercel |
| `V81_SERPER_KEY` | opcional, para buscar fotos; distinta de `SERPER_API_KEY` |

Las claves no se pegan en chats ni se guardan en el repositorio. Cada persona genera la suya en «Equipo → Crear mi clave de pruebas» y entrega solo la huella.

## 3. Publicar (requiere aprobación)
1. Respaldo de la base de la app oficial.
2. En el cambio que se une a `main`, `vercel.json` se reemplaza por `preview/vercel.produccion.json`.
3. La compilación instala la base nueva si está vacía. Si tiene tablas ajenas, se detiene.
4. Revisar `/api/index?op=status` y entrar con la clave de administrador.

**Efecto:** la dirección de producción deja de mostrar la app oficial y muestra el piloto. Los datos de la app oficial quedan en su base, pero el piloto no los ve.

**Volver atrás:** en Vercel, restaurar el despliegue anterior (commit `19ebd60`).

## Primer uso
Cargar primero al menos un material: el piloto no guarda cambios con el inventario vacío.

## Pendiente
- La pantalla todavía dice «pruebas» en varios textos.
- El acceso de otras personas depende de la protección del proyecto en Vercel.
- La versión de producción no se ha probado en un navegador ni contra Turso real.
