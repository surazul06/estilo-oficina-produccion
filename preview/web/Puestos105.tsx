import {useEffect,useState} from 'react'
import {ROLES} from '../../src/domain/tipos'
import {request,revKey,dirtyKey,session} from './session81'
import {area} from './sesion'

const tareas={
 admin:'Contrasta un proyecto, sus compras, costos y despachos con la documentación.',
 almacen:'Verifica un conteo y contrasta una recepción y su movimiento en Almacén.',
 editor:'Sigue una orden desde los materiales hasta su preparación y despacho.',
 planta:'Abre un turno, registra el avance y verifica las unidades terminadas.',
 consulta:'Comprueba que puedes consultar una orden sin modificarla.'
}
const nombres={diseno:'Diseño',coordinacion:'Coordinación',almacen:'Almacén',admin:'Administración',excluir:'No migrar'}
const nombre=k=>nombres[k]||k[0].toUpperCase()+k.slice(1)
export function Puestos105({plan=false,alCargar=undefined}){
 const [datos,D]=useState(null),[error,E]=useState(''),[busy,B]=useState(false)
 const rev=Number(sessionStorage.getItem(revKey))
 useEffect(()=>{
  let activo=true
  request('validacion105').then(r=>{
   if(!activo)return
   if(r.rev!==rev)throw Error('Actualiza el equipo antes de continuar.')
   D(r);alCargar?.(r)
  }).catch(e=>{if(activo)E(e.message)})
  return ()=>{activo=false}
 },[rev])
 async function enviar(e,usuario=null){
  e.preventDefault()
  if(busy)return
  if(sessionStorage.getItem(dirtyKey)||rev!==Number(sessionStorage.getItem(revKey)))return E('Espera la sincronización y vuelve a abrir esta pantalla.')
  const f=Object.fromEntries(new FormData(e.currentTarget))
  B(true);E('')
  try{
   await request('validacion105',{...f,rev,...(usuario?{usuario,nota:f.justificacion}:{})})
   document.activeElement?.blur()
   e.target.reset()
   D(null)
   setTimeout(()=>window.dispatchEvent(new Event('retry82')),100)
  }catch(err){E(err.status===409?'El equipo cambió. Actualiza y verifica tu prueba.':err.message)}
  finally{B(false)}
 }
 const yo=datos?.cuentas.find(x=>x.id===session.id)
 return <section className="panel90" style={{overflowWrap:'anywhere'}}>
 <h2 style={{fontWeight:700,fontSize:17}}>{plan?'Preparación de cuentas':'Mi prueba de puesto'}</h2>
 {error&&<p role="alert">{error}</p>}
 {!datos&&!error&&<p role="status">Consultando el corte…</p>}
 {datos&&plan&&<>
  <p>Propuesta para el acta privada. No crea cuentas ni cambia los permisos actuales. Las cuentas suspendidas se excluyen.</p>
  {datos.cuentas.map(u=><details key={u.id}>
   <summary style={{cursor:'pointer',paddingBlock:10}}>{u.id} · {nombre(u.perfil)} · {u.estado} · {u.destino?nombre(u.destino):'Sin destino'}</summary>
   {u.activo&&<form onSubmit={e=>enviar(e,u.id)}>
    <label>Rol propuesto para {u.id}<select name="destino" required defaultValue={u.destino||''}>
     <option value="">Elegir destino</option>{[...ROLES,'excluir'].map(x=><option value={x} key={x}>{nombre(x)}</option>)}
    </select></label>
    <label>Justificación<input name="justificacion" required minLength={4} maxLength={300} placeholder="Funciones del puesto"/></label>
    <button className="go90" disabled={busy}>Guardar propuesta</button>
   </form>}
  </details>)}
 </>}
 {yo&&!plan&&<>
  <p>Corte {datos.corte} · {yo.estado}{yo.dispositivo?' · '+yo.dispositivo:''}</p>
  <p>{tareas[area]} Registra el resultado al terminar. Solo Administración ve el detalle.</p>
  <form className="flow" onSubmit={e=>enviar(e)}>
   <label>Dispositivo<select required name="dispositivo" defaultValue=""><option value="">Seleccionar</option><option value="celular">Celular</option><option value="escritorio">Escritorio</option></select></label>
   <label>Resultado de mi prueba<select required name="estado" defaultValue=""><option value="">Seleccionar</option><option value="conforme">Conforme</option><option value="observado">Observado</option></select></label>
   <label>Qué comprobaste<input name="nota" minLength={4} maxLength={300} required placeholder="Orden, tarea y resultado"/></label>
   <button className="action" disabled={busy}>Registrar mi prueba</button>
  </form>
 </>}
 </section>
}
