import {cifrar113,registrar113} from './cierre113'
import {aplicacion112} from './equipo112'
import {operacion111} from './operacion111'
import {puente115} from './puente110'
import {cuentas108} from './control108'
import {createHash} from 'node:crypto'
import {diciembre107,documentar107} from '../web/diciembre107'
import {retorno114} from './retorno114'
import {aislar114,aislar115} from './piloto100.mjs'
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
 const origen=almacen96(aislar114(c)),antes=await origen.leer94()
 const retorno=await retorno114(c,cifrar113(privado96(env.V81_BLOB_TOKEN,{get,put}),env.EO113_BACKUP_KEY),antes)
 console.log('V11.5 · retorno desde V11.4',retorno.revision,retorno.adjuntos,retorno.restaurado)
 const nueva=!(await c.execute("SELECT 1 FROM sqlite_master WHERE name='eo115_control'")).rows.length
 const cli=aislar115(c),db=almacen96(cli)
 let r=await instalar96(env,cli)
 const fila=await db.leer94(),prev=JSON.parse(fila.payload),d=structuredClone(prev)
 if(nueva&&(fila.revision!==antes.revision||fila.payload!==antes.payload))throw Error('La copia inicial difiere del origen')
 const libro=d.imports.find(x=>!x.undone&&x.id===d.gearVersion&&x.fingerprint===diciembre107)
 if(libro&&/^[0-9a-f-]{36}$/i.test(libro.fileId)){
  const bytes=await cifrar113(privado96(env.V81_BLOB_TOKEN,{get,put}),env.EO113_BACKUP_KEY).read('v81/'+libro.fileId)
  if(!bytes||Array.from(createHash('sha256').update(bytes).digest()).join('-')!==diciembre107)throw Error('Libro sin verificar')
  const n=documentar107(d.tools,libro.fingerprint,d)
  if(n){
   await db.guardar94(d,prev,Number(fila.revision),'conciliacion107',new Date().toISOString())
   r=await instalar96(env,cli)
  }
  console.log('V11.5 · Excel verificado',n)
 }
 console.log('V11.5 · réplica',r.revision,r.conteo.material,r.conteo.stock,r.extras.Herramientas,r.movimientos,r.diferencias,Object.keys(r.extensiones).length,r.lineasConciliadas)
 console.log('V11.5 · auditoría',r.auditoria.sinConteo,r.auditoria.excel.total,r.auditoria.excel.herramientas,r.auditoria.excel.largos,r.auditoria.excel.saldos,r.auditoria.excel.omitidos,r.auditoria.sinLote.length,r.auditoria.sinFinal.length,r.auditoria.excesos.length)
 const b=await copia96(aislar115(c),cifrar113(privado96(env.V81_BLOB_TOKEN,{get,put}),env.EO113_BACKUP_KEY))
 const restaurada=await restaurar96(cifrar113(privado96(env.V81_BLOB_TOKEN,{get,put}),env.EO113_BACKUP_KEY),b)
 if(restaurada.revision!==r.revision)throw Error('Versión remota modificada durante el ensayo')
 await registrar113(c,b,115)
 console.log('V11.5 · recuperación cifrada',b.revision,b.archivos,b.recuperada)
 const persistencia=await puente115(c,{id:'verificacion-interna',rol:'almacen'})
 if(persistencia.revision!==r.revision)throw Error('Diferencia de revisión')
 console.log('V11.5 · persistencia',persistencia.revision,persistencia.conteos.materiales,persistencia.conteos.herramientas,persistencia.extensiones)
 const usuario=settings(env).users.find(u=>u.role==='admin'&&!d.disabled91?.includes(u.id))
 if(!usuario)throw Error('Sin administrador de prueba')
 const app=aplicacion112(c,{id:usuario.id,rol:'admin',area:'admin'},settings(env).users)
 const estado=await app.request('/api/equipo/estado')
 if(!estado.ok||(await estado.json()).rev!==r.revision)throw Error('La aplicación no recupera el corte')
 console.log('V11.5 · aplicación de equipo',estado.status,r.revision)
 const pruebas=await verificarRoles109()
 const actual=await db.leer94()
 if(actual.revision!==r.revision)throw Error('Cambio de corte')
 const operacion=await operacion111(JSON.parse(actual.payload))
 if(operacion.materiales!==r.conteo.material||operacion.saldos!==r.conteo.stock)throw Error('No coincide el inventario de ensayo')
 console.log('V11.5 · integración nativa',operacion.integracion.extensiones,operacion.integracion.saldo,operacion.integracion.reinicio)
 console.log('V11.5 · operación',operacion.roles,operacion.peticiones,operacion.bloqueos,operacion.recibido,operacion.saldo,operacion.pagado,operacion.despachado,operacion.reinicio,operacion.restaurado,operacion.integridad)
 const piloto=cuentas108(settings(env).users,JSON.parse(actual.payload))
 const anterior=await c.execute("SELECT resumen FROM eo108_informe_migracion WHERE id=1")
 if(!anterior.rows.length)throw Error('No hay referencia del ensayo anterior')
 const historico=JSON.parse(anterior.rows[0].resumen)
 const despues=await origen.leer94()
 if(antes.revision!==despues.revision||antes.payload!==despues.payload)throw Error('Cambio de la revisión de origen')
 const corte={retorno,cifrado:true,operacion,persistencia,hora:new Date().toISOString(),revision:b.revision,recuperados:b.archivos,pruebas,piloto,aislado:true,produccionAutorizada:false}
 const resumen=JSON.stringify({...historico,historico:true,corte115:corte})
 await c.batch(['CREATE TABLE IF NOT EXISTS eo115_informe_migracion (id INTEGER PRIMARY KEY CHECK(id=1), resumen TEXT NOT NULL)',
 {sql:'INSERT OR REPLACE INTO eo115_informe_migracion(id,resumen) SELECT 1,? FROM eo115_control WHERE id=1 AND revision=?',args:[resumen,r.revision]}],'write')
 if((await db.leer94(true)).revision!==r.revision)throw Error('Cambio de revisión')
 console.log('V11.5 · aceptación',pruebas.roles,pruebas.permitidas,pruebas.denegadas,pruebas.anonimas,piloto.activas,corte.hora)
}catch(e){
 console.error('Inicialización V11.5 detenida',e.status||e.code||e.name,e.statementIndex)
 process.exitCode=1
}finally{c.close()}
