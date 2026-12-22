// Una sola aplicación por solicitud. La identidad se obtiene de Better Auth en el servidor.
import {crearApp} from '../../src/api/app'
import {cambio115} from './saldo115'
import {move} from '../web/inventory'
import {guardia,requiereSesion} from '../../src/api/auth-middleware'
import {almacen96} from './pilot96'
import {aislar115} from './piloto100.mjs'
import {lector,puente115} from './puente110'
import {state} from './service.mjs'
import {profile} from './access90.mjs'

export const rutas112={inventario115:'equipo/inventario',saldo115:'equipo/saldo',state:'equipo/estado',head:'equipo/revision',puente112:'equipo/verificar',yo:'yo',materiales:'materiales',modelos:'modelos',proyectos:'proyectos',pedidos:'pedidos'}
export const roles112={admin:'admin',editor:'almacen',almacen:'almacen',planta:'planta',consulta:'visor'}

export function aplicacion112(cliente,sesion,usuarios){
 const db=almacen96(aislar115(cliente))
 const usuario=usuarios.find(u=>u.id===sesion?.id)
 const app=crearApp({
  db:lector(cliente,'rc115_'),almacen:{} as any,
  config:{accesoAbierto:false,diasStockVigente:30,liberacionActiva:false},
  resolverUsuario:async()=>usuario&&sesion?{id:sesion.id,rol:sesion.rol}:null
 })
 const operar=async c=>{
  try{
   const actor=c.get('usuario')
   if(!usuario||actor.id!==usuario.id||roles112[sesion.area]!==actor.rol)return c.json({},403)
   const ruta=c.req.path
   if(ruta==='/api/equipo/verificar')return c.json(await puente115(cliente,actor,app))
   const guardar=c.req.method==='PUT'
   if(guardar&&actor.rol==='visor')return c.json({},403)
   let body
   if(guardar){
    body=await c.req.json().catch(()=>null)
    if(!body||!Number.isSafeInteger(body.rev))return c.json({},400)
    const fila=await db.leer94()
    if(fila.revision!==body.rev)return c.json({},409)
    if(profile(usuario,JSON.parse(fila.payload))!==sesion.area)return c.json({},403)
   }
   if(ruta==='/api/equipo/inventario'){
    const foto=await state(db,usuario,'GET',null,false,usuarios)
    if(foto.area!==sesion.area)return c.json({},403)
    return c.json({rev:foto.rev,mats:foto.data.mats.map(({id,nombre,tipo,unidadCompra,stock})=>({id,nombre,tipo,unidadCompra,stock}))})
   }
   if(ruta==='/api/equipo/saldo'){
    const foto=await state(db,usuario,'GET',null,false,usuarios)
    if(foto.area!==sesion.area)return c.json({},403)
    const cambio=cambio115(foto.data,body,foto.rev)
    const m=foto.data.mats.find(x=>x.id===body.id)
    try{move(foto.data,m,cambio.color,cambio.cantidad,'Conteo manual').by=actor.id}
    catch{return c.json({},422)}
    body={rev:foto.rev,data:foto.data}
   }
   const result=await state(db,usuario,c.req.method,body,ruta==='/api/equipo/revision',usuarios)
   if(result.data){
    if(result.area!==sesion.area)return c.json({},403)
    const verificado=await puente115(cliente,actor,app)
    if(verificado.revision!==result.rev)return c.json({},409)
   }
   return c.json(result)
  }catch(e){
   const status=[400,401,403,404,409,413,422,503].includes(e?.status)?e.status:500
   return c.json({status},status)
  }
 }
 app.put('/api/equipo/saldo',guardia('stock.editar'),operar)
 app.get('/api/equipo/inventario',requiereSesion,operar)
 app.get('/api/equipo/estado',requiereSesion,operar)
 app.put('/api/equipo/estado',requiereSesion,operar)
 app.get('/api/equipo/revision',requiereSesion,operar)
 app.get('/api/equipo/verificar',requiereSesion,operar)
 return app
}
