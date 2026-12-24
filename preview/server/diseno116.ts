// Diseño y despiece oficiales dentro del piloto: la aplicación oficial (src/api) con la identidad del piloto.
// Solo se exponen las rutas de diseño. Inventario, compras y archivos siguen siendo del piloto, para no tener dos saldos.
import {crearApp} from '../../src/api/app'

export const rolDiseno116:Record<string,string>={admin:'admin',almacen:'almacen',planta:'planta',compras:'compras',consulta:'visor'}
const PERMITIDAS=new Set(['yo','modelos','versiones','checklists','proyectos','items','materiales','despachos'])
// Materiales solo se leen: el alta y el saldo son del piloto.
const SOLO_LECTURA=new Set(['materiales'])
const METODOS=new Set(['GET','POST','PUT','PATCH','DELETE'])

export function aplicacionDiseno116(db:any,sesion:{id:string,area:string}|null,almacen:any={}){
 const rol=sesion?rolDiseno116[sesion.area]:undefined
 return crearApp({
  db,almacen,config:{accesoAbierto:false,diasStockVigente:30,liberacionActiva:false},
  resolverUsuario:async()=>sesion&&rol?{id:sesion.id,rol:rol as any}:null
 })
}

/** Convierte /api/diseno/<ruta> en /api/<ruta> de la aplicación oficial, solo para las rutas permitidas. */
export async function atender116(app:{request:(u:string,i?:RequestInit)=>Response|Promise<Response>},metodo:string,url:URL,cuerpo?:unknown){
 const rest=url.pathname.slice('/api/diseno/'.length)
 const primera=rest.split('/')[0]
 if(!METODOS.has(metodo)||!PERMITIDAS.has(primera)||SOLO_LECTURA.has(primera)&&metodo!=='GET')return new Response('{}',{status:403})
 const init:RequestInit={method:metodo}
 if(metodo!=='GET'&&metodo!=='DELETE'&&cuerpo!=null){init.headers={'content-type':'application/json'};init.body=JSON.stringify(cuerpo)}
 return app.request('/api/'+rest+url.search,init)
}

const TIPOS=new Set(['tablero','tubo','perfil','vidrio','acrilico','accesorio','pintura','herramienta','insumo','embalaje','electrico','otro'])
const tipoOficial=(t:string)=>t==='melamina'?'tablero':TIPOS.has(t)?t:'otro'

/**
 * El piloto manda sobre materiales y saldos. El diseño oficial necesita las mismas filas para que sus piezas apunten a un material.
 * Se copian en un solo sentido (piloto → tablas oficiales) y solo cuando cambia la revisión del piloto.
 */
export async function sincronizar116(db:any,mats:any[]){
 const {material,stock}=await import('../../src/db/schema')
 const {inArray}=await import('drizzle-orm')
 const filas=(mats||[]).filter(m=>m&&typeof m.id==='string'&&typeof m.nombre==='string')
 for(let i=0;i<filas.length;i+=40){
  const lote=filas.slice(i,i+40)
  for(const m of lote){
   const dato={
    nombre:m.nombre,tipo:tipoOficial(m.tipo) as any,ubicacion:m.ubicacion??null,
    unidadCompra:String(m.unidadCompra||'unidad'),unidadConsumo:String(m.unidadConsumo||m.unidadCompra||'unidad'),
    factorConversion:m.factorConversion>0?m.factorConversion:1,merma:m.merma>=0&&m.merma<=1?m.merma:0
   }
   await db.insert(material).values({id:m.id,...dato}).onConflictDoUpdate({target:material.id,set:dato})
  }
  const ids=lote.map(m=>m.id)
  await db.delete(stock).where(inArray(stock.materialId,ids))
  const nuevas=lote.flatMap(m=>(m.stock||[]).filter(s=>Number.isFinite(s.cantidad)).map(s=>({materialId:m.id,color:s.color||null,cantidad:s.cantidad})))
  if(nuevas.length)await db.insert(stock).values(nuevas)
 }
 return filas.length
}

/** Las descargas (CSV) conservan su tipo y su nombre de archivo; todo lo demás sale como JSON. */
export function cabeceras116(r:{headers:{get:(n:string)=>string|null}}){
 const tipo=r.headers.get('content-type')
 const salida:Record<string,string>={'Content-Type':tipo&&/^(application\/json|text\/csv)/.test(tipo)?tipo:'application/json'}
 const nombre=r.headers.get('content-disposition')
 if(nombre&&/^attachment; filename="[^"\r\n]+"$/.test(nombre))salida['Content-Disposition']=nombre
 return salida
}
