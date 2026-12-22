// La interfaz permanece en el origen de esta rama. Solo la API de ensayo tiene secretos.
import {readFileSync,writeFileSync} from 'node:fs'
if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='codex/v10-2-integracion')throw Error('Solo para integración en Preview')
if(process.argv[2]==='preparar'){
 const canal=readFileSync('preview/server/gateway112.mjs','utf8')
 writeFileSync('api/index.mjs',canal+"\nexport default canal112('https://estilo-oficina-produccion-1guyr6p4i-jimenezcardenas27-5861.vercel.app',process.env)\n")
}else if(process.argv[2]==='enlazar'){
 const html=readFileSync('dist/index.html','utf8')
 if(!html.includes('V11.2 de prueba')||!html.includes('type="module"')||html.includes('location.replace'))throw Error('Falta la aplicación de equipo')
 if(!readFileSync('api/index.mjs','utf8').includes('export default canal112('))throw Error('Falta la conexión de equipo')
}else throw Error('Paso no reconocido')
