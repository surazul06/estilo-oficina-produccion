import {cruces95} from '../web/cruces95'
import {createHash} from 'node:crypto'
import {allowed,settings} from './service.mjs'
import {leer94,lote94,esquema94} from './unified94'
import {ejecutar92} from './runtime92'

const tablas=['usuario','material','stock','modelo','version_modelo','pieza','accesorio_modelo','proyecto','item_proyecto','avance_estacion','despacho','proveedor','pedido','linea_pedido','cotizacion','compra','recepcion','pago','comprobante','comprobante_compra']
const fallo=status=>{throw Object.assign(Error('Revisión de candidata requerida'),{status})}
const huella=s=>createHash('sha256').update(s).digest('hex')
// Only translate SQL templates, never values or bound parameters.
const sql95=s=>s.replaceAll('eo94_','eo95_')
const adaptar=q=>typeof q==='string'?sql95(q):{...q,sql:sql95(q.sql)}
const leer=(c,head=false)=>leer94({execute:q=>c.execute(adaptar(q))},head)
async function proyectar(query,inicio,lote){
 if(inicio){
  const objetos=await query("SELECT type,sql FROM sqlite_master WHERE type IN ('table','index') AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%' ORDER BY type DESC")
  if(objetos.filter(o=>o.type==='table').length!==31)fallo(422)
  for(const o of objetos){
   const sql=o.sql.replace(/([`"])(\w+)\1\./g,'$1rc95_$2$1.').replace(/REFERENCES (\w+)\(/gi,'REFERENCES "$1"(').replace(/(CREATE (?:UNIQUE )?(?:TABLE|INDEX)|REFERENCES| ON)\s+([`"])(\w+)\2/gi,'$1 $2rc95_$3$2')
   if(!/^CREATE (?:UNIQUE )?(?:TABLE|INDEX) [`"]rc95_/i.test(sql)||/REFERENCES\s+(?![`"]rc95_)/i.test(sql))fallo(422)
   lote.push(sql)
  }
 }else for(const t of [...tablas].reverse())lote.push('DELETE FROM rc95_'+t)
 for(const t of tablas){
  const filas=await query('SELECT * FROM '+t)
  if(!filas.length)continue
  const cols=Object.keys(filas[0])
  if(cols.some(x=>!/^[a-z_0-9]+$/.test(x)))fallo(422)
  lote.push({sql:'INSERT INTO rc95_'+t+' ('+cols.join(',')+') SELECT '+cols.map(k=>"json_extract(value,'$."+k+"')").join(',')+' FROM json_each(?)',args:[JSON.stringify(filas)]})
 }
}
async function escribir(c,d,prev,rev,actor,at){
 const inicio=!prev,rel=[]
 const cambia=inicio||['mats','orders','products87','production86','docs','plant89','suppliers85','projects94','despachos103'].some(k=>JSON.stringify(prev[k])!==JSON.stringify(d[k]))
 const lote=(await lote94(d,prev,rev,actor,at,rev,0,cambia?q=>proyectar(q,inicio,rel):undefined)).map(adaptar)
 if(inicio)lote.unshift(...esquema94.map(sql95),'CREATE TABLE eo95_backup(revision INTEGER PRIMARY KEY,fecha TEXT NOT NULL,payload TEXT NOT NULL CHECK(json_valid(payload)),digest TEXT NOT NULL)')
 const payload=JSON.stringify(d)
 const ext=c.extensiones?.(d,inicio,cambia?null:prev)
 if(ext){lote.push(...ext.antes);rel.push(...ext.despues)}
 lote.push(...rel,{sql:'INSERT INTO eo95_backup VALUES(?,?,?,?)',args:[inicio?rev:rev+1,at,payload,huella(payload)]},
 'DELETE FROM eo95_backup WHERE revision NOT IN (SELECT revision FROM eo95_backup ORDER BY revision DESC LIMIT 5)')
 if(inicio)lote.push({sql:'UPDATE eo95_control SET revision=-1 WHERE (SELECT revision FROM eo94_control WHERE id=1)<>?',args:[rev]})
 try{await c.batch(lote,'write')}catch(e){
  if(!inicio&&Number((await leer(c,true)).revision)!==rev)fallo(409)
  throw e
 }
}
export function almacen95(c){
 return {leer94:(head=false)=>leer(c,head),guardar94:(d,prev,rev,actor,at)=>escribir(c,d,prev,rev,actor,at),execute:q=>c.execute(q),control95:(rev?)=>comprobar95(c,rev)}
}
export async function comprobar95(c,rev?){
 const actual=await leer(c)
 const b=(await c.execute({sql:'SELECT *, (SELECT count(*) FROM eo95_backup) copias FROM eo95_backup WHERE revision=?',args:[rev??actual.revision]})).rows[0]
 if(!b||huella(b.payload)!==b.digest||b.revision===actual.revision&&actual.payload!==b.payload)fallo(422)
 const datos=JSON.parse(b.payload)
 const r=await ejecutar92(datos)
 const fila=(await c.execute('SELECT (SELECT revision FROM eo95_control) rev,'+tablas.map(t=>'(SELECT count(*) FROM rc95_'+t+') AS '+t).join(','))).rows[0]
 if(fila.rev!==actual.revision)fallo(409)
 if(b.revision===actual.revision){
  if(tablas.some(t=>fila[t]!==r.conteo[t]))fallo(422)
  const saldos=(await c.execute('SELECT material_id,color,cantidad FROM rc95_stock')).rows
  const mapa=new Map(saldos.map(s=>[JSON.stringify([s.material_id,s.color||null]),s.cantidad]))
  for(const m of datos.mats)for(const s of m.stock)if(mapa.get(JSON.stringify([m.id,s.color||null]))!==s.cantidad)fallo(422)
 }
 return {movimientos:datos.moves.length,diferencias:cruces95(datos).length,revision:b.revision,actual:actual.revision,copias:b.copias,fecha:b.fecha,conteo:r.conteo,avisos:r.avisos,extras:r.extras,rutas:r.rutas.length,migraciones:r.migraciones,reversion:r.reversion}
}
export async function instalar95(env,c){
 if(!allowed(env)||!settings(env).sql)fallo(403)
 if(!(await c.execute("SELECT name FROM sqlite_master WHERE name='eo95_control'")).rows.length){
  const a=await leer94(c)
  await escribir(c,JSON.parse(a.payload),null,Number(a.revision),'migración',new Date().toISOString())
 }
 return comprobar95(c)
}
