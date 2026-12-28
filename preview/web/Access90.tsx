import {habilitado97} from '../server/ops97.mjs'
import {Activity} from './Review91'
import {useEffect,useState} from 'react'
import {session,request,write} from './session81'
import {db} from './api'
import {area} from './sesion'
export const profiles={
 admin:['Administración','Programación, aprobaciones, costos y permisos.'],
 editor:['Edición operativa','Inventario, pedidos, borradores, OP, partes de planta y despachos.'],
 almacen:['Almacén y preparación','Inventario, pedidos, recepciones, borradores, OP y despachos.'],
 planta:['Planta','Registro de avances y bloqueos. Los demás módulos se consultan.'],
 consulta:['Consulta','Lectura del documento operativo.']
}
export function Access(){
 const [users,U]=useState([]),[error,E]=useState('')
 useEffect(()=>{if(area==='admin')request('members').then(r=>U(r.members)).catch(e=>E(e.message))},[])
 const d=db(),scopes=d.scopes90||[]
 function assign(id,value){
  if(!confirm('¿Asignar '+profiles[value][0]+' a '+id+' en el equipo de prueba? Se retirarán las responsabilidades incompatibles.'))return
  const fresh=db()
  fresh.scopes90=[...(fresh.scopes90||[]).filter(x=>x.id!==id),{id,area:value,at:new Date().toISOString(),by:session.id}]
  if(fresh.asignaciones97)fresh.asignaciones97=fresh.asignaciones97.filter(x=>x.id!==id||habilitado97(users.find(u=>u.id===id),x.area,fresh))
  write(JSON.stringify(fresh));window.dispatchEvent(new CustomEvent('saved',{detail:'Perfil actualizado · comprueba la sincronización'}))
 }
 function toggle(id,disabled){
  if(!confirm((disabled?'¿Reactivar a ':'¿Suspender a ')+id+' en el equipo de prueba? Se retirarán las responsabilidades incompatibles.'))return
  const fresh=db()
  fresh.disabled91=disabled?fresh.disabled91.filter(x=>x!==id):[...(fresh.disabled91||[]),id]
  if(fresh.asignaciones97)fresh.asignaciones97=fresh.asignaciones97.filter(x=>x.id!==id||habilitado97(users.find(u=>u.id===id),x.area,fresh))
  write(JSON.stringify(fresh));window.dispatchEvent(new CustomEvent('saved',{detail:'Acceso actualizado · comprueba la sincronización'}))
 }
 return <><section className="box access90"><h2>{profiles[area][0]}</h2><p>{profiles[area][1]}</p>
 {area==='admin'&&<><h3>Accesos del equipo</h3><p>Puedes limitar editores y suspender cuentas de edición o consulta. Los permisos de escritura se aplican al sincronizar. Los datos operativos y adjuntos son compartidos.</p>
 {users.map(u=>{
 const disabled=d.disabled91?.includes(u.id)
 const selected=u.role==='editor'?scopes.find(x=>x.id===u.id)?.area||u.role:u.role
 return <div className="member90" key={u.id}><div><b>{u.id}{disabled?" · Suspendido":""}</b><small>{profiles[selected][1]}</small></div>
 {u.role==='editor'?<select disabled={disabled} className="pick" value={selected} aria-label={'Perfil de '+u.id} onChange={e=>assign(u.id,e.target.value)}>{['editor','almacen','planta','consulta'].map(k=><option key={k} value={k}>{profiles[k][0]}</option>)}</select>:<strong>{profiles[selected][0]}</strong>}{u.role!=='admin'&&<button className="light90" onClick={()=>toggle(u.id,disabled)}>{disabled?'Reactivar':'Suspender'}</button>}</div>
 })}{error&&<p role="alert">{error}</p>}</>}</section><Activity/></>
}
