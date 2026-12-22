import {createClient} from '@libsql/client/web'
import {ensayo116} from './lectura116'
const e=process.env
if(e.VERCEL!=='1'||e.VERCEL_ENV!=='preview'||e.VERCEL_GIT_COMMIT_REF!=='codex/v11-6-lectura'
 ||!/^libsql:\/\/[a-z0-9-]+\.[a-z0-9.-]+\.turso\.io\/?$/.test(e.TURSO_DATABASE_URL||'')
 ||e.TURSO_DATABASE_URL?.includes('eo-v81-pruebas')||!e.TURSO_AUTH_TOKEN)throw Error('Entorno incorrecto')
try{
 const cliente=createClient({url:e.TURSO_DATABASE_URL!,authToken:e.TURSO_AUTH_TOKEN})
 try{
  const r=await ensayo116(cliente)
  console.log('V11.6 corte',JSON.stringify(r))
 }finally{cliente.close()}
}catch{
 console.error('V11.6 ensayo interrumpido, sin publicar detalles de origen')
 process.exitCode=1
}
