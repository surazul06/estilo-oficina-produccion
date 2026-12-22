import {readFileSync,writeFileSync} from 'node:fs'
if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='codex/v10-2-integracion')throw Error('Solo para revisión')
if(process.argv[2]==='preparar'){
 const codigo=readFileSync('preview/server/vista112.mjs','utf8').replace('export function','function')
 writeFileSync('api/index.mjs',codigo+"\nexport default vista112('https://estilo-oficina-produccion-ibc3z1h8k-jimenezcardenas27-5861.vercel.app',process.env)\n")
}else if(process.argv[2]==='enlazar'){
 const html=readFileSync('dist/index.html','utf8')
 if(!html.includes('V11.5 de prueba')||!html.includes('type="module"')||html.includes('location.replace'))throw Error('Revisar interfaz')
}else throw Error('Paso desconocido')



