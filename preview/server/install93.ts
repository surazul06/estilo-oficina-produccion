import {crearDbMemoria} from '../../src/db/cliente'
import {createClient} from '@libsql/client/web'
import {allowed,settings} from './service.mjs'
import {ensayar} from './replica92'
import {randomBytes} from 'node:crypto'
const error=status=>{throw Object.assign(Error('Instalación de réplica detenida'),{status})}

export async function instalar(env,c){
 if(!allowed(env)||!settings(env).sql)error(403)
 const existentes=(await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")).rows.map(r=>r.name)
 if(existentes.includes('eo93_control')){
  const fila=(await c.execute('SELECT origen FROM eo93_control WHERE id=1')).rows[0]
  if(!fila)error(409)
  return 'existente'
 }
 if(existentes.some(t=>t!=='eo_v81'&&!t.startsWith('_libsql'))||!existentes.includes('eo_v81'))error(409)
 const inicial=(await c.execute('SELECT revision,payload FROM eo_v81 WHERE id=1')).rows[0]
 if(!inicial)error(422)
 const d=JSON.parse(inicial.payload)
 const db=await crearDbMemoria()
 const lote:any[]=[]
 try{
  await ensayar(db,d,async query=>{
   const objetos=await query("SELECT type,name,sql FROM sqlite_master WHERE type IN ('table','index') AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%' ORDER BY type DESC")
   const tablas=objetos.filter(x=>x.type==='table')
   if(tablas.length!==30)error(422)
   for(const o of objetos)lote.push(o.sql)
   lote.push('CREATE TABLE eo93_control(id INTEGER PRIMARY KEY CHECK(id=1),origen INTEGER NOT NULL,revision INTEGER NOT NULL,secret TEXT NOT NULL,fecha TEXT NOT NULL)',
    'CREATE TABLE eo93_historial(revision INTEGER PRIMARY KEY,actor TEXT NOT NULL,accion TEXT NOT NULL,referencia TEXT,fecha TEXT NOT NULL)',
    'CREATE TABLE eo93_origen(modulo TEXT,posicion INTEGER,detalle TEXT NOT NULL,PRIMARY KEY(modulo,posicion))')
   // Only database identifiers from the repository migrations are used here.
   for(const tabla of ['usuario','material','stock','modelo','version_modelo','pieza','accesorio_modelo','proyecto','item_proyecto','avance_estacion','proveedor','pedido','linea_pedido','cotizacion','compra','recepcion','pago','comprobante','comprobante_compra']){
    const filas=await query('SELECT * FROM '+tabla)
    if(!filas.length)continue
    const columnas=Object.keys(filas[0])
    if(columnas.some(x=>!/^[a-z_0-9]+$/.test(x)))error(422)
    lote.push({sql:'INSERT INTO '+tabla+' ('+columnas.join(',')+') SELECT '+columnas.map(k=>"json_extract(value,'$."+k+"')").join(',')+' FROM json_each(?)',args:[JSON.stringify(filas)]})
   }
   const detalles=await query("SELECT * FROM rc_detalle WHERE modulo IN ('tools','pieces','reservas','moves','plant89','cutLog','costs88','pendingLengths','products87','production86')")
   lote.push({sql:"INSERT INTO eo93_origen SELECT json_extract(value,'$.modulo'),json_extract(value,'$.posicion'),json_extract(value,'$.detalle') FROM json_each(?)",args:[JSON.stringify(detalles)]})
  })
 }finally{db.$client.close()}
 lote.push({sql:'INSERT INTO eo93_control VALUES(1,?,0,?,?)',args:[inicial.revision,randomBytes(48).toString('base64url'),new Date().toISOString()]})
 await c.batch(lote,'write')
 return 'creada'
}
if(import.meta.main){
 const e=process.env
 if(!allowed(e)||!settings(e).sql)error(403)
 const c=createClient({url:e.V81_TURSO_URL!,authToken:e.V81_TURSO_TOKEN})
 try{console.log('V9.3 · réplica',await instalar(e,c))}catch(e){console.error('Instalación de prueba detenida',e.status||e.code||'sin código');process.exitCode=1}finally{c.close()}
}
