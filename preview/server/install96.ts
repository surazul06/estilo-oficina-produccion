import {aislar103} from './piloto100.mjs'
import {restaurar96} from './restore96'
import {createClient} from '@libsql/client/web'
import {get,put} from '@vercel/blob'
import {allowed,settings} from './service.mjs'
import {instalar96,copia96} from './pilot96'
import {privado96} from './backup96'
const env=process.env
if(!allowed(env)||!settings(env).sql||!settings(env).files)throw Error('Solo se admite el entorno aislado')
const c=createClient({url:env.V81_TURSO_URL!,authToken:env.V81_TURSO_TOKEN})
try{
 const r=await instalar96(env,aislar103(c))
 console.log('V10.3 · réplica',r.revision,r.conteo.material,r.conteo.stock,r.extras.Herramientas,r.movimientos,r.diferencias,Object.keys(r.extensiones).length,r.lineasConciliadas)
 const b=await copia96(aislar103(c),privado96(env.V81_BLOB_TOKEN,{get,put}))
 const restaurada=await restaurar96(privado96(env.V81_BLOB_TOKEN,{get,put}),b)
 if(restaurada.revision!==r.revision)throw Error('Versión remota modificada durante el ensayo')
 console.log('V10.3 · recuperación',b.revision,b.archivos,b.recuperada)
}catch(e){
 console.error('Inicialización V10.3 detenida',e.status||e.code||e.name,e.statementIndex)
 process.exitCode=1
}finally{c.close()}
