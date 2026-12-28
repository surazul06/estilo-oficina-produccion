// Solo durante la instalación de esta vista previa de Vercel.
// Si faltan las variables del sistema, detener el despliegue.
import {writeFileSync, readdirSync} from 'node:fs'
import {allowed} from './server/entorno.mjs'
if (!allowed(process.env)) {
  throw Error('Esta rama de evaluación solo admite su propio despliegue Preview.')
}
const functions = readdirSync('api').filter(n=>!['entrada.ts','funcion.test.ts','index.mjs'].includes(n))
if (functions.length) throw Error('Revisar las funciones API antes de publicar el entorno aislado.')
writeFileSync('api/index.mjs', "export {default} from '../preview/server/index.mjs'\n")
