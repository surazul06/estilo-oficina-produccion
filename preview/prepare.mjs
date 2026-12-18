// Solo durante la instalación de esta vista previa de Vercel.
// Si faltan las variables del sistema, detener el despliegue.
import {writeFileSync, readdirSync} from 'node:fs'
if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'codex/almacen-v8-preview') {
  throw Error('Esta rama de evaluación solo admite su propio despliegue Preview.')
}
const functions = readdirSync('api').filter(n=>!['entrada.ts','funcion.test.ts','index.mjs'].includes(n))
if (functions.length) throw Error('Revisar las funciones API antes de publicar el entorno aislado.')
writeFileSync('api/index.mjs', 'export default function blocked(req,res){res.statusCode=403;res.end("V8: API desactivada en pruebas") }\n')
