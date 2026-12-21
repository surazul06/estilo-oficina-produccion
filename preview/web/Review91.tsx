import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {replica,request,team,revKey,dirtyKey} from './session81'
import {area} from './sesion'
import {api} from './api'
import {stage} from './stage91'
export function Readiness({d,excel,issues}){
 const [error,E]=useState('')
 async function verificar(e,index){
  e.preventDefault()
  const qty=Number(new FormData(e.currentTarget).get('qty'))
  try{await api('/api/conciliar',{method:'POST',body:JSON.stringify({index,qty})});E('')}catch(err){E(err.message)}
 }
 const result=stage(d),proposal=stage(d,true)
 const pending=result.issues.length+excel.total+issues.length
 const [limit,L]=useState(5)
 const report={version:'9.4',revision:team?sessionStorage.getItem(revKey):null,local:!!replica||!team||!!sessionStorage.getItem(dirtyKey),
  fecha:new Date().toISOString(),alcance:'Ensayo parcial de materiales y stock. No autoriza despliegue.',materiales:d.mats.length,
  propuesta:{tipos:['perfil','vidrio','acrilico'],materiales:proposal.materials.length,saldos:proposal.stock.length,observaciones:proposal.issues},proyectados:result.materials.length,saldos:result.stock.length,observaciones:result.issues,cruces:issues,
  excel:excel.total,pendiente:['Archivos','Usuarios','Reservas y piezas','Compras','Fichas y OP','Planta','Pruebas con usuarios','Restauración']}
 function download(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  a.download='informe-ensayo-v94.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }
 return <>{(d.review94||[]).map((x,i)=>!d.resolved94?.[i]&&<section key={i} className="panel90">
 <h2>Verificar {x.nombre} · {x.color||'sin color'}</h2>
 <p>Equipo {x.actual??'sin conteo'} · Piloto {x.piloto}. Si el conteo físico difiere del saldo, <Link to={'/almacen/'+x.mid}>actualiza la ficha</Link> antes de confirmar.</p>
 <form className="alta94" onSubmit={e=>verificar(e,i)}><label>Conteo físico<input required type="number" step="any" min="0" name="qty"/></label><button className="go90">Verificar y cerrar</button></form></section>)}
 {error&&<p role="alert">{error}</p>}<section className="panel90"><div className="spread90"><h2>Ensayo de migración</h2><button className="light90" onClick={download}>Descargar informe</button></div>
 <p>{report.local?'Copia local':'Versión '+report.revision} · {pending?'Requiere revisión':'Pendiente de validación en entorno aislado'}</p>
 <div className="member90"><b>{result.materials.length} de {d.mats.length} materiales compatibles</b><b>{result.stock.length} saldos proyectados</b><b>{result.issues.length} observaciones de esquema</b></div>
 <div className="member90"><div><b>Con perfil, vidrio y acrílico</b><small>Propuesta de ampliación · sin aplicar</small></div><b>{proposal.materials.length} materiales · {proposal.stock.length} saldos</b></div>
 <p>Simulación en memoria. La melamina pasa a tablero y conserva las planchas. Los perfiles quedan separados. No se escriben datos ni se trasladan adjuntos.</p>
 {result.issues.slice(0,limit).map((x,i)=><Link className="line90" key={i} to={'/almacen/'+x.id}><span>{x.name}<small>{x.message}</small></span>→</Link>)}
 {limit<result.issues.length&&<button className="light90" onClick={()=>L(limit+20)}>Ver más observaciones</button>}</section></>
}
export function Activity(){
 const [log,set]=useState(null),[q,Q]=useState(''),[err,E]=useState(''),[limit,L]=useState(10)
 async function refresh(){
  E('')
  try{set(await request('activity'))}catch(e){E(e.message)}
 }
 useEffect(()=>{if(team&&area==='admin')void refresh()},[])
 if(!team||area!=='admin')return null
 const rows=(log?.events||[]).filter(x=>[x.by,...x.modules,...x.changes,String(x.rev)].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 return <section className="box access90"><div className="spread90"><h2>Actividad del equipo</h2><button className="light90" onClick={refresh}>Actualizar historial</button></div>
 <p>Últimas 250 versiones guardadas desde V9.1 · hora de Lima</p>
 <input type="search" className="pick w-full" placeholder="Buscar usuario, módulo o versión" aria-label="Filtrar actividad" value={q} onChange={e=>{Q(e.target.value);L(10)}}/>
 {err?<p role="alert">{err}</p>:!log?<p>Consultando…</p>:!rows.length?<p>Sin registros para mostrar.</p>:rows.slice(0,limit).map(x=><div key={x.rev} className="member90"><div><b>V{x.rev} · {x.by}</b><small>{new Date(x.at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</small></div><div>{x.modules.join(' · ')}{x.changes.map(c=><small key={c}>{c}</small>)}</div></div>)}
 {rows.length>limit&&<button className="light90" onClick={()=>L(limit+20)}>Ver más actividad</button>}</section>
}
