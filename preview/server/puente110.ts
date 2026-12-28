import {drizzle} from 'drizzle-orm/libsql/web'
import {getTableName,is,Table} from 'drizzle-orm'
import * as schema from '../../src/db/schema'
import {crearApp} from '../../src/api/app'
import {puede,puedeVerPrecios} from '../../src/domain/permisos'
import {ROLES} from '../../src/domain/tipos'
import {almacen96,comprobarExtensiones} from './pilot96'
import {aislar110,aislar111,aislar112,aislar113,aislar114,aislar115} from './piloto100.mjs'

const tablas=new Set(Object.values(schema).filter(t=>is(t,Table)).map(t=>getTableName(t as Table)))
function negar(status:number):never{throw Object.assign(Error('Verifica sesión y revisión del piloto'),{status})}
// Exclusivo para las cuatro consultas GET internas de Drizzle. No recibe SQL del navegador.
export function lector(c,prefijo){
 const client={execute:({sql,args})=>{
  if(!/^select /i.test(sql)||sql.includes(';'))negar(403)
  let n=0
  const scoped=sql.replace(/\b(from|join)\s+("[a-z_0-9]+")/gi,(_,op,nombre)=>{
   const t=nombre.slice(1,-1)
   if(!tablas.has(t))negar(403)
   n++
   return op+' "'+prefijo+t+'" as '+nombre
  })
  if(!n||n!==sql.match(/\b(from|join)\s+/gi)?.length)negar(403)
  return c.execute({sql:scoped,args})
 }}
 return drizzle(client as any) as any
}
const recursos={materiales:'mats',modelos:'products87',proyectos:'production86',pedidos:'orders'}
export const puente110=(c,identidad)=>verificar(c,identidad,aislar110,'rc110_')
export const puente111=(c,identidad)=>verificar(c,identidad,aislar111,'rc111_')
export const puente112=(c,identidad,app?)=>verificar(c,identidad,aislar112,'rc112_',app)
export const puente113=(c,identidad,app?)=>verificar(c,identidad,aislar113,'rc113_',app)
export const puente114=(c,identidad,app?)=>verificar(c,identidad,aislar114,'rc114_',app)
export const puente115=(c,identidad,app?)=>verificar(c,identidad,aislar115,'rc115_',app)
async function verificar(c,identidad,aislar,prefijo,instancia?){
 if(!identidad?.id||![...ROLES,'visor'].includes(identidad.rol))negar(403)
 const cli=aislar(c),db=almacen96(cli),fila=await db.leer94()
 const d=JSON.parse(fila.payload)
 if(d.disabled91?.includes(identidad.id))negar(403)
 const app=instancia??crearApp({db:lector(c,prefijo),almacen:{} as any,config:{liberacionActiva:false,diasStockVigente:30,accesoAbierto:false},resolverUsuario:async()=>identidad})
 const yo=await app.request('/api/yo')
 if(!yo.ok||(await yo.json()).rol!==identidad.rol)negar(403)
 const conteos:Record<string,number>={}
 await Promise.all(Object.entries(recursos).map(async([ruta,clave])=>{
  const r=await app.request('/api/'+ruta)
  if(!r.ok)negar(r.status)
  const datos=await r.json(),esperados=d[clave]||[]
  const indices=new Map<string,any>(esperados.map(x=>[x.id,x]))
  if(datos.length!==indices.size)negar(409)
  for(const x of datos){
   const orig=indices.get(x.id)
   if(!orig)negar(409)
   indices.delete(x.id)
   if(ruta==='materiales'&&(x.nombre!==orig.nombre||x.stock.length!==orig.stock.length||
    orig.stock.some(s=>!x.stock.some(t=>(s.color||null)===(t.color||null)&&s.cantidad===t.cantidad))))negar(409)
  }
  conteos[ruta]=datos.length
 }))
 const ext=await comprobarExtensiones(cli,d)
 conteos.herramientas=ext.herramienta
 if(Number((await db.leer94(true)).revision)!==Number(fila.revision))negar(409)
 const rol=identidad.rol
 return {revision:fila.revision,rol,conteos,extensiones:Object.keys(ext).length,precios:puedeVerPrecios(rol),stock:puede(rol,'stock.editar'),compras:puede(rol,'compra.registrar'),avance:puede(rol,'avance.registrar')}
}
