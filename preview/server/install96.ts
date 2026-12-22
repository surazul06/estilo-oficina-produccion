import {puente110} from './puente110'
import {cuentas108} from './control108'
import {createHash} from 'node:crypto'
import {diciembre107,documentar107} from '../web/diciembre107'
import {aislar110} from './piloto100.mjs'
import {restaurar96} from './restore96'
import {createClient} from '@libsql/client/web'
import {get,put} from '@vercel/blob'
import {allowed,settings} from './service.mjs'
import {verificarRoles109,aislamiento109} from './corte109'
import {instalar96,copia96,almacen96} from './pilot96'
import {privado96} from './backup96'
const env=process.env
if(!aislamiento109(env)||!allowed(env)||!settings(env).sql||!settings(env).files)throw Error('Solo se admite el entorno aislado')
const c=createClient({url:env.V81_TURSO_URL!,authToken:env.V81_TURSO_TOKEN})
try{
 const cli=aislar110(c),db=almacen96(cli)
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
  console.log('V11.0 · Excel verificado',n)
 }
 console.log('V11.0 · réplica',r.revision,r.conteo.material,r.conteo.stock,r.extras.Herramientas,r.movimientos,r.diferencias,Object.keys(r.extensiones).length,r.lineasConciliadas)
 console.log('V11.0 · auditoría',r.auditoria.sinConteo,r.auditoria.excel.total,r.auditoria.excel.herramientas,r.auditoria.excel.largos,r.auditoria.excel.saldos,r.auditoria.excel.omitidos,r.auditoria.sinLote.length,r.auditoria.sinFinal.length,r.auditoria.excesos.length)
 const b=await copia96(aislar110(c),privado96(env.V81_BLOB_TOKEN,{get,put}))
 const restaurada=await restaurar96(privado96(env.V81_BLOB_TOKEN,{get,put}),b)
 if(restaurada.revision!==r.revision)throw Error('Versión remota modificada durante el ensayo')
 console.log('V11.0 · recuperación',b.revision,b.archivos,b.recuperada)
 const persistencia=await puente110(c,{id:'verificacion-interna',rol:'almacen'})
 if(persistencia.revision!==r.revision)throw Error('Diferencia de revisión')
 console.log('V11.0 · persistencia',persistencia.revision,persistencia.conteos.materiales,persistencia.conteos.herramientas,persistencia.extensiones)
 const pruebas=await verificarRoles109()
 const actual=await db.leer94()
 if(actual.revision!==r.revision)throw Error('Cambio de corte')
 const piloto=cuentas108(settings(env).users,JSON.parse(actual.payload))
 const anterior=await c.execute("SELECT resumen FROM eo108_informe_migracion WHERE id=1")
 if(!anterior.rows.length)throw Error('No hay referencia del ensayo anterior')
 const historico=JSON.parse(anterior.rows[0].resumen)
 const corte={persistencia,hora:new Date().toISOString(),revision:b.revision,recuperados:b.archivos,pruebas,piloto,aislado:true,produccionAutorizada:false}
 const resumen=JSON.stringify({...historico,historico:true,corte110:corte})
 await c.batch(['CREATE TABLE IF NOT EXISTS eo110_informe_migracion (id INTEGER PRIMARY KEY CHECK(id=1), resumen TEXT NOT NULL)',
 {sql:'INSERT OR REPLACE INTO eo110_informe_migracion(id,resumen) SELECT 1,? FROM eo110_control WHERE id=1 AND revision=?',args:[resumen,r.revision]}],'write')
 if((await db.leer94(true)).revision!==r.revision)throw Error('Cambio de revisión')
 console.log('V11.0 · aceptación',pruebas.roles,pruebas.permitidas,pruebas.denegadas,pruebas.anonimas,piloto.activas,corte.hora)
}catch(e){
 console.error('Inicialización V11.0 detenida',e.status||e.code||e.name,e.statementIndex)
 process.exitCode=1
}finally{c.close()}
