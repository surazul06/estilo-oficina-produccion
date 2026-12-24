// Diseño y despiece oficiales dentro del piloto: la aplicación oficial (src/api) con la identidad del piloto.
// Solo se exponen las rutas de diseño. Inventario, compras y archivos siguen siendo del piloto, para no tener dos saldos.
import {crearApp} from '../../src/api/app'

export const rolDiseno116:Record<string,string>={admin:'admin',almacen:'almacen',planta:'planta',compras:'compras',consulta:'visor'}
const PERMITIDAS=new Set(['yo','modelos','versiones','checklists','proyectos','items'])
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
 if(!METODOS.has(metodo)||!PERMITIDAS.has(primera))return new Response('{}',{status:403})
 const init:RequestInit={method:metodo}
 if(metodo!=='GET'&&metodo!=='DELETE'&&cuerpo!=null){init.headers={'content-type':'application/json'};init.body=JSON.stringify(cuerpo)}
 return app.request('/api/'+rest+url.search,init)
}
