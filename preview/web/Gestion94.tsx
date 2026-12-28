import {useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {db,api} from './api'
import {area} from './sesion'
import {Activity} from './Review91'
import {team} from './session81'
import './v94.css'

export function CampoProyecto({d}){
 const [params]=useSearchParams()
 const proyectos=d.projects94||[]
 const [elegido,E]=useState(proyectos.find(p=>p.id===params.get('proyecto'))?.id||'')
 const p=proyectos.find(x=>x.id===elegido)
 return <>{proyectos.length>0&&<label>Proyecto registrado<select name="projectId94" value={elegido} onChange={e=>E(e.target.value)}><option value="">Ingresar nombre</option>{proyectos.map(x=><option key={x.id} value={x.id}>{x.codigoOp} · {x.nombre}</option>)}</select></label>}
 <label>Proyecto<input required key={elegido} name="project" maxLength={80} placeholder="Nombre del proyecto" defaultValue={p?.nombre||''} readOnly={!!p}/></label></>
}
export function Proyectos(){
 const [params]=useSearchParams(),d=db(),[q,Q]=useState(params.get('buscar')||''),[form,F]=useState(false),[error,E]=useState('')
 const proyectos=d.projects94||[]
 const lista=proyectos.filter(x=>norm([x.nombre,x.cliente,x.codigoOp].join(' ')).includes(norm(q)))
 async function crear(e){
  e.preventDefault()
  try{await api('/api/proyectos',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});Q('');F(false);E('')}catch(err){E(err.message)}
 }
 return <main className="hub90"><div className="head90"><div><div className="eyebrow90">Planificación · {proyectos.length} proyectos</div><h1>Proyectos</h1></div>
 {area==='admin'&&<button className="go90" onClick={()=>F(!form)}>{form?'Cancelar':'+ Nuevo proyecto'}</button>}</div>
 {form&&<form className="panel90 alta94" onSubmit={crear}>
 {Object.entries({codigoOp:'Código',nombre:'Proyecto',cliente:'Cliente'}).map(([k,t])=><label key={k}>{t}<input required name={k} maxLength={k==='codigoOp'?50:80}/></label>)}
 <label>Norma<select name="normaAplicable"><option value="expediente">Expediente</option><option value="minedu_ebr">MINEDU EBR</option></select></label>
 <button className="go90">Guardar proyecto</button>{error&&<p role="alert">{error}</p>}</form>}
 <input className="busca94" type="search" placeholder="Buscar código, cliente o proyecto" aria-label="Buscar proyecto" value={q} onChange={e=>Q(e.target.value)}/>
 {!lista.length&&<section className="panel90"><h2>{q?'Sin coincidencias':'Aún no hay proyectos registrados'}</h2><p>Las órdenes anteriores se pueden consultar en Producción.</p><Link className="more90" to="/produccion">Ver órdenes →</Link></section>}
 <div className="tarjetas94">{lista.map(p=>{
 const ops=(d.production86||[]).filter(x=>x.projectId94===p.id)
 return <section key={p.id} className="panel90"><small>{p.codigoOp} · {p.normaAplicable==='expediente'?'Expediente':'MINEDU EBR'}</small><h2>{p.nombre}</h2><p>{p.cliente} · {ops.length} OP vinculadas</p>
 {ops.map(o=><Link className="line90" key={o.id} to={'/produccion/'+o.id}><span>{o.code}<small>{o.product}</small></span>→</Link>)}
 <Link className="more90" to={"/traza?proyecto="+encodeURIComponent("p:"+p.id)}>Ver trazabilidad →</Link>{area==='admin'&&<Link className="more90" to={"/rentabilidad?proyecto="+encodeURIComponent("p:"+p.id)}>Rentabilidad →</Link>}
 {['admin','almacen','editor'].includes(area)&&<Link className="more90" to={'/produccion/nueva?proyecto='+encodeURIComponent(p.id)}>Crear OP para este proyecto →</Link>}</section>})}</div></main>
}
export function Actividad(){
 const d=db()
 return <main className="hub90"><div className="head90"><h1>Actividad</h1><Link className="light90" to="/revision">Revisión de datos</Link></div>
 <section className="panel90"><h2>Registros del equipo</h2><div className="accesos94">
 {[[d.tools,'Herramientas','/almacen/herramientas'],[d.products87,'Productos','/productos'],[d.production86,'Órdenes','/produccion'],[d.plant89?.filter(x=>x.kind==='plan'),'Turnos','/planta'],[d.orders,'Pedidos','/pedidos'],[d.reservas?.filter(x=>!x.closed),'Reservas abiertas','/almacen/movimientos/reservas']].map(([xs,t,to])=><Link key={to} to={to}><b>{xs?.length||0}</b>{t} →</Link>)}</div></section>
 {team&&area==='admin'?<Activity/>:<p>El historial de versiones está disponible para Administración.</p>}
 {area==='admin'&&!!d.pilotLog94?.length&&<section className="panel90"><h2>Operaciones importadas del piloto</h2>{d.pilotLog94.map(x=><div className="member90" key={x.revision}><b>V{x.revision} · {x.actor}</b><span>{x.accion} · {new Date(x.fecha).toLocaleString('es-PE',{timeZone:'America/Lima'})}</span></div>)}</section>}
 </main>
}
