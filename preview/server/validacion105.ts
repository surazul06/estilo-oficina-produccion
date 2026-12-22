import {ROLES} from '../../src/domain/tipos'
import {enabled,record} from './activity91.mjs'
import {profile} from './access90.mjs'
import {resumen100} from './piloto100.mjs'

function exigir(ok,status=422){
 if(!ok)throw Object.assign(Error('Revisa la prueba de puesto y la versión del equipo'),{status})
}
export function plan105(d,usuarios,corte){
 const registros=(d.piloto100||[]).filter(e=>e.version==='11.2'&&e.corte===corte)
 return usuarios.map(u=>{
  const perfil=profile(u,d),activo=!d.disabled91?.includes(u.id)
  const prueba=registros.findLast(e=>e.area==='prueba105'&&e.by===u.id&&e.perfil===perfil)
  const plan=registros.findLast(e=>e.area==='destino105'&&e.usuario===u.id&&e.perfil===perfil)
  return {id:u.id,perfil,activo,estado:activo?(prueba?.estado??'pendiente'):'suspendido',
   destino:activo?(plan?.destino??null):'excluir',dispositivo:prueba?.dispositivo??null}
 })
}
export async function registro105(db,user,b,usuarios){
 const row=await db.leer94(),prev=JSON.parse(row.payload),rev=Number(row.revision)
 enabled(prev,user)
 exigir(b?.rev===rev,409)
 const {corte}=resumen100(prev,rev)
 const at=new Date().toISOString()
 const datos={version:'11.2',by:user.id,at,rev:rev+1,corte,nota:typeof b.nota==='string'?b.nota.trim():''}
 let entry
 if(Object.hasOwn(b,'usuario')){
  exigir(user.role==='admin',403)
  const objetivo=usuarios.find(u=>u.id===b.usuario)
  exigir(objetivo&&!prev.disabled91?.includes(objetivo.id))
  exigir(ROLES.includes(b.destino)||b.destino==='excluir')
  entry={...datos,area:'destino105',perfil:profile(objetivo,prev),usuario:objetivo.id,destino:b.destino,estado:'propuesto'}
 }else{
  exigir(['conforme','observado'].includes(b.estado)&&['celular','escritorio'].includes(b.dispositivo))
  entry={...datos,area:'prueba105',perfil:profile(user,prev),dispositivo:b.dispositivo,estado:b.estado}
 }
 exigir(datos.nota.length>=4&&datos.nota.length<=300)
 const d={...prev,piloto100:[...(prev.piloto100||[]),entry]}
 d.history91=record(prev,d,user,usuarios,rev+1,at)
 exigir(Buffer.byteLength(JSON.stringify(d))<=1500000,413)
 await db.guardar94(d,prev,rev,user.id,at)
 return entry
}
