import {drizzle} from 'drizzle-orm/libsql/web'
import {crearApp} from '../../src/api/app'
import {crearAuth} from '../../src/api/auth'
import {allowed,settings} from './service.mjs'
import {enabled} from './activity91.mjs'
import {profile} from './access90.mjs'
import {createHash} from 'node:crypto'
import * as schema from '../../src/db/schema'

function fallo(status:number,mensaje='Operación no disponible'):never{throw Object.assign(Error(mensaje),{status})}
export async function estado93(c){
 const fila=(await c.execute('SELECT origen,revision FROM eo93_control WHERE id=1')).rows[0]
 return {origen:Number(fila.origen),rev:Number(fila.revision)}
}
export async function piloto(env,c,key,token,b){
 if(!allowed(env)||!settings(env).sql)fallo(403)
 const action=b?.action
 const porSesion=b?.unificada&&action!=='entrar'
 const identidad=u=>b?.unificada?'rc111-'+createHash('sha256').update(JSON.stringify([u.id,u.hash,u.role])).digest('hex'):'rc93-'+u.id
 const usuarios=settings(env).users
 let user
 if(!porSesion){
  if(!/^[a-f0-9]{64}$/.test(key||''))fallo(401)
  const hash=createHash('sha256').update(key).digest('hex')
  user=usuarios.find(u=>u.hash===hash)
  if(!user)fallo(401)
 }
 async function perfil(user){
 const fuente=(await c.execute(b?.unificada?"SELECT json_extract(base,'$.scopes90') AS perfiles,json_extract(base,'$.disabled91') AS bajas FROM eo111_control WHERE id=1":"SELECT json_extract(payload,'$.scopes90') AS perfiles,json_extract(payload,'$.disabled91') AS bajas FROM eo_v81 WHERE id=1")).rows[0]
 const doc={scopes90:JSON.parse(fuente.perfiles||'[]'),disabled91:JSON.parse(fuente.bajas||'[]')}
 enabled(doc,user)
 const area=profile(user,doc)
 const rol=({editor:'almacen',planta:'planta',admin:'admin',almacen:'almacen',consulta:'visor'})[area]
 if(!rol)fallo(403)
 return {rol,area}
 }
 const inicial=user?await perfil(user):null
 const {secret}=(await c.execute('SELECT secret FROM eo93_control WHERE id=1')).rows[0]
 const db=drizzle(c,{schema})
 const auth=crearAuth(db,{secret,baseURL:'https://replica.example.invalid'})
 const {internalAdapter:sesiones}=await auth.$context
 const actual=token?await sesiones.findSession(token):null
 if(porSesion){
  if(!actual||!['verificar','salir'].includes(action))fallo(401)
  user=usuarios.find(u=>identidad(u)===actual.user.id)
  if(!user)fallo(401)
 }
 const {rol,area}=inicial??await perfil(user)
 const id=identidad(user)
 if(action==='entrar'){
  await db.insert(schema.usuario).values({id,nombre:user.id,correo:id+'@example.invalid',rol,actualizadoEn:new Date()})
    .onConflictDoUpdate({target:schema.usuario.id,set:{rol,actualizadoEn:new Date()}})
  if(token&&(await sesiones.findSession(token))?.user.id===id)await sesiones.deleteSession(token)
  const s=await sesiones.createSession(id,true)
  return {token:s.token,rol}
 }
 if(!token)fallo(401)
 if(!actual||actual.user.id!==id||actual.session.expiresAt.getTime()<=Date.now()||Date.now()-actual.session.createdAt.getTime()>8*3600000)fallo(401)
 if(action==='verificar'){if(actual.user.rol!==rol)fallo(401);return {rol,id:user.id,area}}
 if(action==='salir'){await sesiones.deleteSession(token);return {ok:true}}
 const rutaId=encodeURIComponent(String(b.id||''))
 const operar=async (cliente,method,path)=>{
  const app=crearApp({db:drizzle(cliente,{schema}),resolverUsuario:async()=>({id,rol}),config:{accesoAbierto:false,diasStockVigente:30,liberacionActiva:true},almacen:{} as any})
  const r=await app.request('/api/'+path,{method,headers:{'content-type':'application/json'},body:method==='GET'?undefined:JSON.stringify(b.datos||{})})
  const resultado=await r.json()
  if(!r.ok)fallo(r.status,resultado.error)
  return resultado
 }
 if(action==='leer'){
  const antes=await estado93(c)
  const [materiales,pedidos,modelos,proyectos,historial,anexos]=await Promise.all([
   ...['materiales','pedidos','modelos','proyectos'].map(p=>operar(c,'GET',p)),
   c.execute('SELECT * FROM eo93_historial ORDER BY revision DESC LIMIT 30'),
   c.execute('SELECT modulo,count(*) AS cantidad FROM eo93_origen GROUP BY modulo')])
  if(antes.rev!==(await estado93(c)).rev)fallo(409)
  return {...antes,rol,usuario:user.id,materiales,pedidos,modelos,proyectos,historial:historial.rows,anexos:anexos.rows}
 }
 if(action==='detalle'&&rutaId)return operar(c,'GET','pedidos/'+rutaId)
 const rutas=new Map([['stock','materiales/'+rutaId+'/stock'],['pedido','pedidos'],['compra','pedidos/lineas/'+rutaId+'/compras'],['recibir','compras/'+rutaId+'/recepciones'],['modelo','modelos'],['proyecto','proyectos']])
 const ruta=rutas.get(action)
 if(!ruta||!Number.isSafeInteger(b.rev))fallo(400)
 if(rol==='visor')fallo(403)
 const tx=await c.transaction('write')
 try{
  const siguiente=await tx.execute({sql:'UPDATE eo93_control SET revision=revision+1 WHERE id=1 AND revision=?',args:[b.rev]})
  if(siguiente.rowsAffected!==1)fallo(409)
  const resultado=await operar(tx,action==='stock'?'PUT':'POST',ruta)
  await tx.execute({sql:'INSERT INTO eo93_historial VALUES(?,?,?,?,?)',args:[b.rev+1,user.id,action,resultado.id||b.id||null,new Date().toISOString()]})
  await tx.commit()
  return {...resultado,rev:b.rev+1}
 }catch(e){if(!tx.closed)await tx.rollback();throw e}
}
