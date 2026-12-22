import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {replica,request,storage,key,dirtyKey} from './session81'
import {db} from './api'
import {inspect} from './overview90'
import {totals} from './api'

export function AbrirReplica(){
 const [msg,M]=useState(''),[busy,B]=useState(false)
 async function iniciar(){
  B(true)
  try{
   if(storage.getItem(dirtyKey))throw Error('Sincroniza los cambios del equipo antes de iniciar.')
   const r=await request('state')
   if(!r.data)throw Error('Aún no hay una carga compartida para copiar.')
   if(storage.getItem(dirtyKey))throw Error('Hay cambios pendientes. Vuelve a intentarlo.')
   storage.removeItem('eo:92:informe')
   const id=crypto.randomUUID()
   storage.setItem('eo:92:'+id,JSON.stringify(r.data))
   storage.setItem('eo:92:base',String(r.rev))
   storage.setItem('eo:92:modo',id)
   location.hash='/equipo';location.reload()
  }catch(e){M(e.message);B(false)}
 }
 return <section className="box"><h2>Réplica local · V10.5</h2><p>Ensaya los módulos con una copia independiente del equipo. Los cambios se quedan en esta pestaña y puedes descartarlos al terminar.</p>
 <button className="go90" style={{color:'white',textAlign:'center'}} disabled={busy} onClick={iniciar}>{busy?'Copiando…':'Abrir réplica aislada'}</button><p role="alert">{msg}</p></section>
}
export function Banda(){
 const [estado,E]=useState('Preparando…')
 useEffect(()=>{
  let n=0,t
  async function validar(){
   const i=++n
   E('Verificando…')
   try{
    const r=await request('rc92',db())
    if(i!==n)return
    storage.setItem('eo:92:informe',JSON.stringify({...r,at:new Date().toISOString()}))
    E('Verificada · '+r.motor)
   }catch(e){
    if(i!==n)return
    storage.removeItem('eo:92:informe')
    E(e.status===422?'Revisar datos':'Sin validar · '+e.message)
   }
   window.dispatchEvent(new Event('informe92'))
  }
  const cambio=()=>{++n;clearTimeout(t);storage.removeItem('eo:92:informe');E('Cambio local · verificando…');window.dispatchEvent(new Event('informe92'));t=setTimeout(validar,350)}
  window.addEventListener('saved',cambio)
  window.addEventListener('validar92',validar)
  void validar()
  return()=>{++n;clearTimeout(t);window.removeEventListener('saved',cambio);window.removeEventListener('validar92',validar)}
 },[])
 return <div className="sync82"><div role="status"><strong>Réplica aislada · sin sincronización</strong>{estado}</div><Link to="/equipo">Control RC →</Link></div>
}
export function Control(){
 const leer=()=>JSON.parse(storage.getItem('eo:92:informe')||'null')
 const [r,R]=useState(leer)
 useEffect(()=>{const f=()=>R(leer());window.addEventListener('informe92',f);return()=>window.removeEventListener('informe92',f)},[])
 function salir(){
  if(!confirm('¿Descartar los cambios y archivos de esta réplica y volver al equipo?'))return
  indexedDB.deleteDatabase('eo-rc-'+replica)
  for(const k of [key,key+'-local',key+'-sample','eo:92:modo','eo:92:informe','eo:92:base'])storage.removeItem(k)
  location.hash='/equipo';location.reload()
 }
 const d=db();totals(d)
 const {issues,excel}=inspect(d)
 const base=storage.getItem('eo:92:base')
 function descargar(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({version:'9.2',base,...r,excel:excel.total,cruces:issues.length,autorizado:false},null,2)],{type:'application/json'}))
  a.download='ensayo-RC92.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }
 return <main className="hub90"><div className="head90"><div><div className="eyebrow90">V10.5 · Copia de la versión {base}</div><h1>Control de la réplica</h1></div>
 <button className="light90" onClick={salir}>Descartar y volver al equipo</button></div>
 <section className="panel90"><div className="spread90"><h2>{r?'Ensayo completado':'Validación pendiente'}</h2><button className="light90" onClick={()=>window.dispatchEvent(new Event('validar92'))}>Repetir ensayo</button></div>
 <p>Los cambios se validan en memoria y se revierten en el servidor. La copia de trabajo sigue en esta pestaña. No se publican cambios ni se envían pedidos.</p>
 {r&&<><div className="member90"><b>{r.motor} · {r.migraciones} migraciones</b><b>Reversión comprobada</b></div>
 {['Materiales','Modelos','Proyectos de OP','Pedidos'].map((x,i)=><Link className="line90" key={x} to={['/almacen','/productos','/produccion','/pedidos'][i]}><span>{x}<small>Lectura verificada en la API oficial</small></span><b>{r.rutas[i]}</b> →</Link>)}
 <Link className="line90" to="/planta"><span>Planta<small>{r.conteo.avance_estacion} avances por estación trasladados</small></span><b>{r.turnos} turnos</b> →</Link>
 <p>{r.extensiones} registros cotejados en la tabla temporal. Los saldos pasan por las reglas de Almacén.</p>
 <details><summary>Ver recuento por tabla</summary>{Object.entries(r.conteo).map(([k,v])=><div key={k} className="member90">{k}<b>{String(v)}</b></div>)}</details>
 <button className="go90" onClick={descargar}>Descargar resultado</button></>}
 </section>
 <section className="panel90"><h2>Pendiente antes de publicar</h2>
 <Link className="line90" to="/revision"><span>Revisión de datos<small>{excel.total} de Excel · {issues.length} cruces</small></span>→</Link>
 {r?.avisos.map(a=><p key={a}>{a}</p>)}
 <p>Usuarios, historial, retazos, herramientas, reservas, costos y programación detallada siguen en el modelo de prueba. Los adjuntos nuevos quedan en este navegador hasta descartar la réplica. La búsqueda externa de fotos está desactivada.</p></section></main>
}
