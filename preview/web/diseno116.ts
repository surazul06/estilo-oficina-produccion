// Llamadas de las pantallas oficiales de diseño al servidor del piloto (/api/diseno/...).
import {session,team} from './session81'

const RUTAS=/^\/api\/(yo|modelos|versiones|checklists|proyectos|items|materiales|despachos)(\/|$|\?)/
const PANTALLAS=/^#\/(modelos|checklists|diseno|proyectos\/[^/?]+)/

/** Una pantalla oficial de diseño está abierta y la llamada es de las que atiende el servidor oficial. */
export const esDiseno116=(ruta:string,hash=globalThis.location?.hash||'')=>PANTALLAS.test(hash)&&RUTAS.test(ruta)

export async function llamarDiseno116(ruta:string,opciones:RequestInit={},Error_:new(s:number,m:string)=>Error){
 if(!team)throw new Error_(401,'Entra al equipo para usar el diseño y el despiece.')
 const headers=new Headers(opciones.headers)
 if(session?.id)headers.set('x-eo-actor',session.id)
 if(typeof opciones.body==='string'&&!headers.has('content-type'))headers.set('content-type','application/json')
 let res:Response
 try{res=await fetch('/api/diseno/'+ruta.slice(5),{...opciones,headers,cache:'no-store'})}
 catch{throw new Error_(0,'No hay conexión con el servidor. Inténtalo de nuevo')}
 const texto=await res.text().catch(()=>'')
 let cuerpo:any=null
 try{cuerpo=texto?JSON.parse(texto):null}catch{}
 if(!res.ok){
  const propio=res.status<500&&typeof cuerpo?.error==='string'?cuerpo.error:''
  throw new Error_(res.status,propio||({401:'Acceso no válido o revocado',403:'No tienes permiso para hacer esto',404:'No se encontró lo que buscabas',409:'Alguien cambió esto mientras lo editabas. Recarga e inténtalo de nuevo',413:'El archivo es demasiado grande',503:'El diseño aún no está instalado en esta base'} as Record<number,string>)[res.status]||'Hubo un problema en el servidor. Inténtalo de nuevo en un momento')
 }
 return cuerpo
}
