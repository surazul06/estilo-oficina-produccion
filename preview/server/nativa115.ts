import {drizzle} from 'drizzle-orm/libsql/web'
import {crearApp} from '../../src/api/app'
import {guardia,requiereSesion} from '../../src/api/auth-middleware'
import {almacen96,comprobarExtensiones} from './pilot96'
import * as schema from '../../src/db/schema'

import {cambio115} from './saldo115'
export {cambio115}
function rechazar(status):never{throw Object.assign(Error('Cambio de saldo detenido'),{status})}
// Solo se instala en la copia desechable que crea operacion111, nunca en la base remota.
export async function preparar115(c,origen){
 await c.execute('CREATE TABLE eo95_control(id INTEGER PRIMARY KEY,revision INTEGER)')
 await c.execute('INSERT INTO eo95_control VALUES(1,1)')
 const d=structuredClone(origen)
 await almacen96(c).guardar94(d,null,1,'inicio',new Date().toISOString())
 await c.execute('CREATE TABLE cambios115(id INTEGER PRIMARY KEY,rev INTEGER NOT NULL)')
 await c.execute('INSERT INTO cambios115 VALUES(1,1)')
 for(const t of ['material','stock'])for(const op of ['INSERT','UPDATE','DELETE']){
  await c.execute('CREATE TRIGGER observar_'+t+'_'+op+' AFTER '+op+' ON '+t+' BEGIN UPDATE cambios115 SET rev=rev+1 WHERE id=1; END')
 }
}
async function leer(c){
 const [control,materiales,saldos]=await c.batch(['SELECT rev FROM cambios115 WHERE id=1','SELECT id,nombre,tipo,unidad_compra FROM material','SELECT material_id,color,cantidad,actualizado_en FROM stock'],'read')
 const rev=Number(control.rows[0].rev)
 const mats=materiales.rows.map(m=>({id:m.id,nombre:m.nombre,tipo:m.tipo,unidadCompra:m.unidad_compra,
  stock:saldos.rows.filter(s=>s.material_id===m.id).map(s=>({color:s.color,cantidad:s.cantidad,actualizadoEn:new Date(Number(s.actualizado_en)).toISOString()}))}))
 return {rev,mats}
}
export function montar115(app,c){
 app.get('/api/equipo/inventario',requiereSesion,async ctx=>ctx.json(await leer(c)))
 app.get('/api/equipo/estado',requiereSesion,async ctx=>{
  if(ctx.get('usuario').rol!=='admin')return ctx.json({},403)
  const almacen=almacen96(c),data=JSON.parse((await almacen.leer94()).payload)
  const extensiones=await comprobarExtensiones(c,data)
  const {rev,mats}=await leer(c)
  const prev=new Map(data.mats.map(m=>[m.id,m]))
  data.mats=mats.map(m=>({...m,...((prev.get(m.id)??{}) as object),stock:m.stock}))
  return ctx.json({rev,data,area:'admin',extensiones:Object.keys(extensiones).length})
 })
 app.put('/api/equipo/saldo',guardia('stock.editar'),async ctx=>{
  const body=await ctx.req.json().catch(()=>null)
  const actor=ctx.get('usuario')
  const foto=await leer(c)
  const tx=await c.transaction('write')
  try{
   const rev=Number((await tx.execute('SELECT rev FROM cambios115 WHERE id=1')).rows[0].rev)
   if(rev!==foto.rev)rechazar(409)
   const cambio=cambio115(foto,body,rev)
   const nativa=crearApp({db:drizzle(tx as any,{schema}) as any,almacen:{} as any,resolverUsuario:async()=>actor,config:{accesoAbierto:false,diasStockVigente:30,liberacionActiva:false}})
   const r=await nativa.request('/api/materiales/'+encodeURIComponent(body.id)+'/stock',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(cambio)})
   if(!r.ok)rechazar(r.status)
   const nuevo=Number((await tx.execute('SELECT rev FROM cambios115 WHERE id=1')).rows[0].rev)
   if(nuevo!==rev+1)rechazar(409)
   await tx.commit()
   return ctx.json({rev:nuevo,...await r.json()})
  }catch(e){
   if(!tx.closed)await tx.rollback()
   return ctx.json({},[400,401,403,404,409,422].includes(e.status)?e.status:500)
  }
 })
}
