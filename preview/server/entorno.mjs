// Candado del piloto, sin dependencias para poder usarlo antes de instalar.
export const branch='codex/almacen-v8-preview'
// Producción queda apagada salvo que alguien la encienda a propósito con EO_PILOTO_PRODUCCION=si en la rama main.
export function produccion(e){
 return e.VERCEL_ENV==='production'&&e.VERCEL_GIT_COMMIT_REF==='main'&&e.EO_PILOTO_PRODUCCION==='si'
}
export function allowed(e){
 return e.VERCEL_ENV==='preview'&&e.VERCEL_GIT_COMMIT_REF===branch||produccion(e)
}
