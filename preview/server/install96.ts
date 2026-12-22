import {aislar106} from './piloto100.mjs'
import {restaurar96} from './restore96'
import {createClient} from '@libsql/client/web'
import {get,put} from '@vercel/blob'
import {allowed,settings} from './service.mjs'
import {ensayar106} from './ensayo106'
import {instalar96,copia96,almacen96} from './pilot96'
import {privado96} from './backup96'
const env=process.env
if(!allowed(env)||!settings(env).sql||!settings(env).files)throw Error('Solo se admite el entorno aislado')
const c=createClient({url:env.V81_TURSO_URL!,authToken:env.V81_TURSO_TOKEN})
try{
 const r=await instalar96(env,aislar106(c))
 console.log('V10.6 · réplica',r.revision,r.conteo.material,r.conteo.stock,r.extras.Herramientas,r.movimientos,r.diferencias,Object.keys(r.extensiones).length,r.lineasConciliadas)
 console.log('V10.6 · auditoría',r.auditoria.sinConteo,r.auditoria.excel.total,r.auditoria.excel.herramientas,r.auditoria.excel.largos,r.auditoria.excel.saldos,r.auditoria.excel.omitidos,r.auditoria.sinLote.length,r.auditoria.sinFinal.length,r.auditoria.excesos.length)
 const b=await copia96(aislar106(c),privado96(env.V81_BLOB_TOKEN,{get,put}))
 const restaurada=await restaurar96(privado96(env.V81_BLOB_TOKEN,{get,put}),b)
 if(restaurada.revision!==r.revision)throw Error('Versión remota modificada durante el ensayo')
 console.log('V10.6 · recuperación',b.revision,b.archivos,b.recuperada)
 await c.execute('CREATE TABLE IF NOT EXISTS eo106_informe_migracion (id INTEGER PRIMARY KEY CHECK(id=1), resumen TEXT NOT NULL)')
 if(!(await c.execute('SELECT id FROM eo106_informe_migracion WHERE id=1')).rows.length){
  const url=env.TURSO_DATABASE_URL,authToken=env.TURSO_AUTH_TOKEN
  if(!url||!authToken||! /^(libsql|https):\/\/[a-z0-9.-]+\.turso\.io\/?$/i.test(url)||new URL(url).hostname===new URL(env.V81_TURSO_URL!).hostname||authToken===env.V81_TURSO_TOKEN)throw Error('Origen no disponible')
  const actual=await almacen96(aislar106(c)).leer94()
  if(Number(actual.revision)!==r.revision)throw Error('Cambio de revisión')
  const fuente=createClient({url,authToken})
  try{
   const res=await ensayar106(fuente,JSON.parse(actual.payload),r.revision)
   await c.execute({sql:'INSERT INTO eo106_informe_migracion(id,resumen) VALUES(1,?)',args:[JSON.stringify(res)]})
   console.log('V10.6 · origen',res.hora,res.tablas,res.origen.material,res.origen.stock,res.origen.proyecto,res.origen.modelo,res.origen.pedido,res.origen.usuario)
   console.log('V10.6 · campos',JSON.stringify(res.motivos))
   console.log('V10.6 · simulación',res.altas,res.saldos,res.coincidentes,res.iguales,res.materialesEnConflicto,res.saldosEnConflicto,res.omitidos,res.operaciones,res.reversion)
  }finally{fuente.close()}
 }
}catch(e){
 console.error('Inicialización V10.6 detenida',e.status||e.code||e.name,e.statementIndex)
 process.exitCode=1
}finally{c.close()}
