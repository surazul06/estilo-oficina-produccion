// Solo durante la instalación de esta vista previa de Vercel.
// Si faltan las variables del sistema, detener el despliegue.
import {writeFileSync, readdirSync} from 'node:fs'
if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'codex/almacen-v8-preview') {
  throw Error('Esta rama de evaluación solo admite su propio despliegue Preview.')
}
const functions = readdirSync('api').filter(n=>!['entrada.ts','funcion.test.ts','index.mjs'].includes(n))
if (functions.length) throw Error('Revisar las funciones API antes de publicar el entorno aislado.')
writeFileSync('api/index.mjs', "export {default} from '../preview/server/index.mjs'\n")

if(process.env.VERCEL_GIT_COMMIT_MESSAGE?.trim()==='Almacen V8.2 - Serper preview validation 82a' && process.env.V81_SERPER_KEY && process.env.V81_SERPER_KEY!==process.env.SERPER_API_KEY){
 const {searchImages,storeImage}=await import('./server/serper.mjs')
 const r=await searchImages(process.env.V81_SERPER_KEY.trim(),'bisagra cazoleta 35 mm',fetch)
 let valid=false
 if(r.items?.length)await storeImage(r.items[0].url,'',{put:async()=>{valid=true}},fetch)
 console.log('SERPER82',r.error||r.items.length,'thumbnail',valid)
}
