import {createClient} from '@libsql/client/web'
import {drizzle} from 'drizzle-orm/libsql/web'
import {crearApp} from '../../src/api/app'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {allowed,settings} from './service.mjs'
import {esquema94,lote94} from './unified94'
function parar(status){throw Object.assign(Error('No se pudo inicializar V9.4'),{status})}
export async function instalar94(env,c){
 if(!allowed(env)||!settings(env).sql)parar(403)
 if((await c.execute("SELECT name FROM sqlite_master WHERE name='eo94_control'")).rows.length){
  if(!(await c.execute('SELECT revision FROM eo94_control WHERE id=1')).rows.length)parar(409)
  return 'existente'
 }
 const [inicial]=(await c.execute('SELECT revision,payload FROM eo_v81 WHERE id=1')).rows
 const [piloto]=(await c.execute('SELECT revision,origen FROM eo93_control WHERE id=1')).rows
 if(!inicial||!piloto)parar(409)
 const d=JSON.parse(inicial.payload),at=new Date().toISOString()
 const app=crearApp({db:drizzle(c) as any,resolverUsuario:async()=>({id:'operador-rc',rol:'admin'}),config:{liberacionActiva:true,diasStockVigente:30},almacen:{} as any})
 async function leer(ruta){
  const r=await app.request('/api/'+ruta)
  if(!r.ok)parar(422)
  return r.json()
 }
 const log=(await c.execute('SELECT * FROM eo93_historial ORDER BY revision DESC')).rows
 d.pilotLog94=log.map(x=>({...x}));d.review94=[]
 const cambios=(k,id)=>log.some(x=>x.accion===k&&x.referencia===id)
 const [mats,pedidos,modelos,proyectos]=await Promise.all(['materiales','pedidos','modelos','proyectos'].map(leer))
 const afectado=new Set(log.filter(x=>x.accion==='stock').map(x=>x.referencia))
 for(const p of pedidos){
  if(!log.some(x=>['compra','pedido','recibir'].includes(x.accion)))break
  const detalle=await leer('pedidos/'+encodeURIComponent(p.id))
  const original=d.orders.find(o=>o.id===p.id)
  if(!original&&cambios('pedido',p.id))d.orders.unshift(detalle)
  for(const l of detalle.lineas){
   const destino=original?.lineas.find(x=>x.id===l.id)
   for(const k of l.compras){
    if(destino&&cambios('compra',k.id)&&!destino.compras.some(x=>x.id===k.id))destino.compras.push(k)
    const compra=destino?.compras.find(x=>x.id===k.id)
    for(const r of k.recepciones)if(cambios('recibir',r.id)){
     afectado.add(l.materialId)
     if(compra&&!compra.recepciones.some(x=>x.id===r.id))compra.recepciones.push(r)
    }
   }
  }
 }
 for(const m of mats.filter(x=>afectado.has(x.id))){
  const original=d.mats.find(x=>x.id===m.id)
  if(!original)parar(409)
  for(const s of m.stock){
   const old=original.stock.find(x=>norm(x.color||'')===norm(s.color||''))
   if(old?.cantidad===s.cantidad)continue
   if(inicial.revision!==piloto.origen){
    d.review94.push({mid:m.id,nombre:m.nombre,color:s.color,actual:old?.cantidad??null,piloto:s.cantidad})
   }else if(old)Object.assign(old,s)
   else original.stock.push(s)
  }
 }
 for(const m of modelos.filter(x=>cambios('modelo',x.id))){
  if(d.products87?.some(p=>norm(p.sku)===norm(m.codigo)))parar(409)
  ;(d.products87??=[]).push({id:m.id,sku:m.codigo,versions:[],draft:{name:m.nombre,family:m.categoria,base:1,rev:1,by:'Piloto V9.3',at,lines:[]}})
 }
 d.projects94=proyectos.filter(p=>cambios('proyecto',p.id))
 const rev=Number(inicial.revision)
 const lote=await lote94(d,null,rev,'migración',at,rev,Number(piloto.revision))
 await c.batch([...esquema94,...lote,{sql:'UPDATE eo94_control SET revision=-1 WHERE (SELECT revision FROM eo_v81 WHERE id=1)<>? OR (SELECT revision FROM eo93_control WHERE id=1)<>?',args:[rev,piloto.revision]}],'write')
 return 'creada'
}
if(import.meta.main){
 const e=process.env
 if(!allowed(e)||!settings(e).sql)parar(403)
 const c=createClient({url:e.V81_TURSO_URL!,authToken:e.V81_TURSO_TOKEN})
 try{console.log('V9.4 · base integrada',await instalar94(e,c))}catch(e){console.error('Migración detenida',e.status||e.code||'sin código');process.exitCode=1}finally{c.close()}
}
