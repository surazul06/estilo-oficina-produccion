import {readFileSync,writeFileSync} from 'node:fs'
if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='codex/v10-2-integracion')throw Error('Solo para revisión')
if(process.argv[2]==='preparar'){
 const codigo=['gateway112','vista112'].map(x=>readFileSync('preview/server/'+x+'.mjs','utf8').replace('export function','function')).join('\n')
 const inicio=`
const origen='https://estilo-oficina-produccion-1guyr6p4i-jimenezcardenas27-5861.vercel.app'
const local=vista112(origen,process.env)
const servicio=canal112(origen,process.env)
export default async function equipo(req,res){
 if(!process.env.EO112_PREVIEW_SHARE||Date.now()>=1798553132000)return local(req,res)
 const u=new URL(req.url,'https://localhost')
 if(req.method==='GET'&&(u.pathname==='/api/equipo/estado'||u.searchParams.get('op')==='state')&&!req.headers.cookie?.split(/; */).some(s=>s.startsWith('__Host-eo112=')))return local(req,res)
 if(u.pathname!=='/api/salud'&&u.searchParams.get('op')!=='status')return servicio(req,res)
 const temporal={statusCode:200,setHeader(){},end(data){this.data=data}}
 await servicio(req,temporal)
 if(temporal.statusCode>=500)return local(req,res)
 res.setHeader('Content-Type','application/json')
 res.setHeader('Cache-Control','private, no-store')
 res.statusCode=temporal.statusCode
 return res.end(temporal.data)
}
`
 writeFileSync('api/index.mjs',codigo+inicio)
}else if(process.argv[2]==='enlazar'){
 const html=readFileSync('dist/index.html','utf8')
 if(!html.includes('V11.2 de prueba')||!html.includes('type="module"')||html.includes('location.replace'))throw Error('Revisar interfaz')
}else throw Error('Paso desconocido')

