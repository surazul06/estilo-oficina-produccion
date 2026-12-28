// Candado del piloto, sin dependencias para poder usarlo antes de instalar.
export const branch='codex/almacen-v8-preview'
// Producción queda apagada salvo que alguien la encienda a propósito con EO_PILOTO_PRODUCCION=si en la rama main.
export function produccion(e){
 return e.VERCEL_ENV==='production'&&e.VERCEL_GIT_COMMIT_REF==='main'&&e.EO_PILOTO_PRODUCCION==='si'
}
// Ensayo: el piloto completo en una vista previa, con base y archivos propios como en producción.
export const ramaEnsayo='claude/project-thread-vlyev2'
export function ensayo(e){
 return e.VERCEL_ENV==='preview'&&e.VERCEL_GIT_COMMIT_REF===ramaEnsayo
}
// Entornos con recursos propios, instalados por el instalador.
export function propia(e){
 return produccion(e)||ensayo(e)
}
export function allowed(e){
 return e.VERCEL_ENV==='preview'&&e.VERCEL_GIT_COMMIT_REF===branch||propia(e)
}
// Vercel nombra el token <prefijo>_READ_WRITE_TOKEN al conectar un Blob; se acepta con el prefijo V81_BLOB.
export function normalizar(e){
 if(!e.V81_BLOB_TOKEN&&e.V81_BLOB_READ_WRITE_TOKEN)e.V81_BLOB_TOKEN=e.V81_BLOB_READ_WRITE_TOKEN
 return e
}
