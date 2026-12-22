// Comprobación en memoria, sin cuentas, archivos ni clientes remotos.
import {Hono} from 'hono'
import {drizzle} from 'drizzle-orm/libsql/web'
import {memoria106} from './ensayo106'
import {crearAuth,crearUsuarioInvitado,resolverUsuarioDeAuth} from '../../src/api/auth'
import {autenticar,guardia} from '../../src/api/auth-middleware'
import * as schema from '../../src/db/schema'
import {permisos108} from './control108'
import {crearApp} from '../../src/api/app'
export const aislamiento109=e=>['TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','BETTER_AUTH_SECRET','BLOB_READ_WRITE_TOKEN'].every(k=>e[k]==='OFFLINE_V109')
const comprobar=ok=>{if(!ok)throw Error('Permisos de aceptación inconsistentes')}
export async function verificarRoles109(){
 const c=await memoria106()
 try{
  const db=drizzle(c,{schema}) as any
  const config={secret:crypto.randomUUID()+crypto.randomUUID(),baseURL:'https://ensayo.example.com'}
  const auth=crearAuth(db,config),resolver=resolverUsuarioDeAuth(auth)
  const api=crearApp({db,resolverUsuario:resolver,config:{accesoAbierto:false,diasStockVigente:30,liberacionActiva:false},almacen:{} as any})
  const matriz=permisos108(),acciones=matriz.find(p=>p.rol==='admin')!.acciones
  const app=new Hono()
  app.use('*',autenticar(resolver,false))
  const total={roles:0,permitidas:0,denegadas:0,anonimas:0}
  for(const a of acciones){
   app.post('/'+a,guardia(a),c=>c.body(null,204))
  }
  for(const a of acciones){
   comprobar((await app.request('/'+a,{method:'POST'})).status===401)
   total.anonimas++
  }
  for(const p of matriz){
   const correo=p.rol+'@example.com',clave=crypto.randomUUID()
   await crearUsuarioInvitado(db,{rol:p.rol,correo,nombre:p.rol,clave},config)
   const res=await auth.api.signInEmail({body:{email:correo,password:clave},asResponse:true})
   comprobar(res.ok)
   const headers={cookie:res.headers.get('set-cookie')!.split(';')[0]}
   const yo=await api.request('/api/yo',{headers})
   const identidad=await yo.json()
   comprobar(yo.ok&&(identidad.rol??identidad.usuario?.rol)===p.rol)
   for(const a of acciones){
    const r=await app.request('/'+a,{method:'POST',headers})
    const permite=p.acciones.includes(a)
    comprobar(r.status===(permite?204:403))
    if(permite)total.permitidas++;else total.denegadas++
   }
   await auth.api.signOut({headers})
   comprobar((await app.request('/stock.editar',{method:'POST',headers})).status===401)
   total.roles++
  }
  return total
 }finally{c.close()}
}
