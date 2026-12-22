export const ticket='eo:81:session'
export const session=JSON.parse(globalThis.sessionStorage?.getItem(ticket)||'null')
export const team=!!session?.active
export const storage=team?globalThis.sessionStorage:globalThis.localStorage
export const replica=team&&session.role==='admin'&&storage.getItem('eo:92:modo')||''
export const key=replica?'eo:92:'+replica:team?'eo:81:work':'eo:v8:inventario'
export const revKey='eo:81:rev',dirtyKey='eo:81:dirty'
export async function request(op,body?,token?:string){
 if(replica&&body&&op!=='rc92')throw Error('La réplica bloquea las escrituras externas')
 const upload=body instanceof Blob
 const headers={}
 if(session?.id&&op!=='sesion94')headers['x-eo-actor']=session.id
 if(token&&op==='sesion94'&&body?.action==='entrar')headers['x-eo-key']=token
 if(body)headers['content-type']=upload?body.type||'application/octet-stream':'application/json'
 const ruta=({inventario115:'/api/equipo/inventario',state:'/api/equipo/estado',head:'/api/equipo/revision',puente112:'/api/equipo/verificar'})[op]
 const res=await fetch(ruta||'/api?op='+op,{method:body?op==='images'?'POST':'PUT':'GET',headers,body:upload?body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(op==='copia96'?110000:20000)})
 if(!res.ok)throw Object.assign(Error(({401:'Acceso no válido o revocado',403:'Sin permiso',409:'Hay cambios de otra persona',422:'Revisa unidades, piezas, referencias o cantidades antes de sincronizar',413:'El archivo o inventario supera el límite',503:'Servicio de prueba sin configurar'})[res.status]||'No se pudo conectar al servicio de prueba'),{status:res.status})
 if(replica&&op==='status')return {...await res.json(),images:false}
 return op.startsWith('file&')&&!body?res.blob():res.json()
}
export function write(snapshot){
 if(team&&(session.role==='consulta'||session.area==='consulta'))throw Error('Solo lectura')
 storage.setItem(key,snapshot)
 if(team&&!replica)storage.setItem(dirtyKey,'1')
}
