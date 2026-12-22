import {createHash} from 'node:crypto'
import {diciembre107,documentar107} from '../web/diciembre107'
import {aislar107} from './piloto100.mjs'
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
 const cli=aislar107(c),db=almacen96(cli)
 let r=await instalar96(env,cli)
 const fila=await db.leer94(),prev=JSON.parse(fila.payload),d=structuredClone(prev)
 const libro=d.imports.find(x=>!x.undone&&x.id===d.gearVersion&&x.fingerprint===diciembre107)
 if(libro&&/^[0-9a-f-]{36}$/i.test(libro.fileId)){
  const bytes=await privado96(env.V81_BLOB_TOKEN,{get,put}).read('v81/'+libro.fileId)
  if(!bytes||Array.from(createHash('sha256').update(bytes).digest()).join('-')!==diciembre107)throw Error('Libro sin verificar')
  const n=documentar107(d.tools,libro.fingerprint,d)
  if(n){
   await db.guardar94(d,prev,Number(fila.revision),'conciliacion107',new Date().toISOString())
   r=await instalar96(env,cli)
  }
  console.log('V10.7 · Excel verificado',n)
 }
 console.log('V10.7 · réplica',r.revision,r.conteo.material,r.conteo.stock,r.extras.Herramientas,r.movimientos,r.diferencias,Object.keys(r.extensiones).length,r.lineasConciliadas)
 console.log('V10.7 · auditoría',r.auditoria.sinConteo,r.auditoria.excel.total,r.auditoria.excel.herramientas,r.auditoria.excel.largos,r.auditoria.excel.saldos,r.auditoria.excel.omitidos,r.auditoria.sinLote.length,r.auditoria.sinFinal.length,r.auditoria.excesos.length)
 const b=await copia96(aislar107(c),privado96(env.V81_BLOB_TOKEN,{get,put}))
 const restaurada=await restaurar96(privado96(env.V81_BLOB_TOKEN,{get,put}),b)
 if(restaurada.revision!==r.revision)throw Error('Versión remota modificada durante el ensayo')
 console.log('V10.7 · recuperación',b.revision,b.archivos,b.recuperada)
 await c.execute('CREATE TABLE IF NOT EXISTS eo107_informe_migracion (id INTEGER PRIMARY KEY CHECK(id=1), resumen TEXT NOT NULL)')
 if(!(await c.execute('SELECT id FROM eo107_informe_migracion WHERE id=1')).rows.length){
  const url=env.TURSO_DATABASE_URL,authToken=env.TURSO_AUTH_TOKEN
  if(!url||!authToken||! /^(libsql|https):\/\/[a-z0-9.-]+\.turso\.io\/?$/i.test(url)||new URL(url).hostname===new URL(env.V81_TURSO_URL!).hostname||authToken===env.V81_TURSO_TOKEN)throw Error('Origen no disponible')
  const actual=await almacen96(aislar107(c)).leer94()
  if(Number(actual.revision)!==r.revision)throw Error('Cambio de revisión')
  const fuente=createClient({url,authToken})
  try{
   const res=await ensayar106(fuente,JSON.parse(actual.payload),r.revision)
   await c.execute({sql:'INSERT INTO eo107_informe_migracion(id,resumen) VALUES(1,?)',args:[JSON.stringify(res)]})
   console.log('V10.7 · origen',res.hora,res.tablas,res.origen.material,res.origen.stock,res.origen.proyecto,res.origen.modelo,res.origen.pedido,res.origen.usuario)
   console.log('V10.7 · equivalencias',JSON.stringify(res.reglas),res.circuito,res.aislados)
   console.log('V10.7 · campos',JSON.stringify(res.motivos))
   console.log('V10.7 · simulación',res.altas,res.saldos,res.coincidentes,res.iguales,res.materialesEnConflicto,res.saldosEnConflicto,res.omitidos,res.operaciones,res.reversion)
  }finally{fuente.close()}
 }
}catch(e){
 console.error('Inicialización V10.7 detenida',e.status||e.code||e.name,e.statementIndex)
 process.exitCode=1
}finally{c.close()}
