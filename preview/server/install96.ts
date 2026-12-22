import {aislar104} from './piloto100.mjs'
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
 const r=await instalar96(env,aislar104(c))
 console.log('V10.4 · réplica',r.revision,r.conteo.material,r.conteo.stock,r.extras.Herramientas,r.movimientos,r.diferencias,Object.keys(r.extensiones).length,r.lineasConciliadas)
 console.log('V10.4 · auditoría',r.auditoria.sinConteo,r.auditoria.excel.total,r.auditoria.excel.herramientas,r.auditoria.excel.largos,r.auditoria.excel.saldos,r.auditoria.excel.omitidos,r.auditoria.sinLote.length,r.auditoria.sinFinal.length,r.auditoria.excesos.length)
 const b=await copia96(aislar104(c),privado96(env.V81_BLOB_TOKEN,{get,put}))
 const restaurada=await restaurar96(privado96(env.V81_BLOB_TOKEN,{get,put}),b)
 if(restaurada.revision!==r.revision)throw Error('Versión remota modificada durante el ensayo')
 console.log('V10.4 · recuperación',b.revision,b.archivos,b.recuperada)
}catch(e){
 console.error('Inicialización V10.4 detenida',e.status||e.code||e.name,e.statementIndex)
 process.exitCode=1
}finally{c.close()}
