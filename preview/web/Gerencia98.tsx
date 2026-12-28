import {Margen,Gantt} from './Panel99'
import {useEffect,useState} from 'react'
import {Link,Navigate,useSearchParams} from 'react-router-dom'
import {db,totals} from './api'
import {area} from './sesion'
import {session} from './session81'
import {inspect} from './overview90'
import {replay,compare,lima} from '../server/plant89.mjs'
import {areas97} from '../server/ops97.mjs'
import {avisos98,clave98,historia98,resumen98} from './gestion98'
import './gerencia98.css'
const soles=n=>n==null?'Sin registro':n.toLocaleString('es-PE',{style:'currency',currency:'PEN'})
const fecha=s=>s?.length===10?s.split('-').reverse().join('/'):new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
const tabs={gerencia:'Panel gerencial',alertas:'Centro de alertas',traza:'Trazabilidad',gantt:'Calendario Gantt',rentabilidad:'Rentabilidad por proyecto'}
export function Gerencia({vista}){
 const [params,P]=useSearchParams(),[limite,L]=useState(25),[ahora,T]=useState(lima())
 useEffect(()=>{const t=setInterval(()=>T(lima()),30000);return()=>clearInterval(t)},[])
 const admin=area==='admin',key=params.get('proyecto')||'',f=params.get('tipo')||'',mias=params.has('mias')
 if(['gerencia','rentabilidad'].includes(vista)&&!admin)return <Navigate to="/alertas" replace/>
 const d=db();totals(d)
 const r=inspect(d,ahora),state=replay(d)
 const all=r.jobs.map(j=>({...j,cost:admin?compare(d,state,j.o):null}))
 const grupos=new Map((d.projects94||[]).map(p=>['p:'+p.id,p.codigoOp+' · '+p.nombre+' · '+p.cliente]))
 for(const j of all)if(!grupos.has(clave98(j.o)))grupos.set(clave98(j.o),j.o.project+(j.o.projectId94?'':' · '+j.o.code))
 const s=resumen98(d,all,key),jobs=s.jobs
 const avisos=avisos98(d,jobs,ahora,key),lista=avisos.filter(a=>!mias||a.persona&&a.persona===session?.id)
 const filtro=lista.filter(a=>!f||a.tipo===f)
 const activas=jobs.filter(j=>!j.done||!j.o.closed),turnos=jobs.flatMap(j=>j.turns),fin=turnos.filter(t=>t.state==='Terminada').length
 const eventos=vista==='traza'?historia98(d,jobs,admin,key):[]
 const url=(v,k=key,t='')=>'/'+v+'?'+new URLSearchParams({...k&&{proyecto:k},...t&&{tipo:t}})
 function elegir(k,t,m){L(25);P({...k&&{proyecto:k},...t&&{tipo:t},...m&&{mias:'1'}})}
 const fichas=[['Órdenes abiertas',activas.length,'traza',''],['Retrasos',avisos.filter(x=>x.tipo==='Retrasos').length,'alertas','Retrasos'],['Faltantes',avisos.filter(x=>x.tipo==='Faltantes').length,'alertas','Faltantes'],['Turnos terminados',fin+' / '+turnos.length,'traza','']]
 const ordenes=<section className="panel90"><h2>Avance por orden</h2>
 {!jobs.length&&<p>No hay órdenes vinculadas a esta selección. <Link className="more90" to="/proyectos">Ver proyectos →</Link></p>}
 {jobs.map(j=><article className="fila98" key={j.o.id}><div><Link to={'/produccion/'+j.o.id}><b>{j.o.code} · {j.o.project}</b></Link><small>{j.o.product} · {j.o.due?'Entrega '+fecha(j.o.due):'Sin fecha'}</small></div>
 <div>Materiales · {j.percent} %<progress max="100" value={j.percent}/></div>
 <Link to={'/planta/'+j.o.id}>Planta · {j.finished}/{j.turns.length}<progress max={j.turns.length||1} value={j.finished}/></Link>
 {vista==='gerencia'?<Link className="mas98" to={url('traza',clave98(j.o))}>Ver trazabilidad →</Link>:<Link className="mas98" to={'/produccion/'+j.o.id}>Abrir OP →</Link>}</article>)}</section>
 const bandeja=<section className="panel90"><div className="spread90"><h2>{vista==='gerencia'?'Prioridades':'Alertas visibles'} · {filtro.length}</h2>
 {vista==='gerencia'&&<Link className="mas98" to={url('alertas')}>Ver todas →</Link>}</div>
 {!filtro.length&&<p>Sin alertas para esta selección.</p>}
 {filtro.slice(0,vista==='gerencia'?5:limite).map((a,i)=><article className="alerta98" key={i}><span data-tipo={a.tipo}>{a.tipo}</span>
 <div><b>{a.titulo}</b><small>{a.detalle}</small>{a.j&&<Link className="mas98" to={url('traza',clave98(a.j.o))}>{a.j.o.code} · {a.j.o.project}</Link>}</div>
 <div>{areas97[a.area]}<small>{a.persona||(a.j?'Sin responsable':'General')}</small></div>
 <Link className="ir98" to={a.to}>Revisar →</Link></article>)}
 {vista==='alertas'&&limite<filtro.length&&<button className="light90" onClick={()=>L(limite+25)}>Mostrar más</button>}</section>
 return <main className="hub90 g98">
 <header><div><small>Operaciones · Lima · {ahora.slice(11)}</small><h1>{tabs[vista]}</h1></div>
 <label>Proyecto u orden sin vincular<select value={key} onChange={e=>elegir(e.target.value,'',false)}><option value="">Todos los proyectos</option>{[...grupos].map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></header>
 <nav>{Object.keys(tabs).filter(k=>!['gerencia','rentabilidad'].includes(k)||admin).map(k=><Link key={k} aria-current={k===vista?'page':undefined} to={url(k)}>{{gerencia:'Resumen',alertas:'Alertas · '+avisos.length,traza:'Historial',gantt:'Gantt',rentabilidad:'Margen'}[k]}</Link>)}</nav>
 {vista==='gantt'&&<Gantt key={key} jobs={jobs} ahora={ahora}/>}
 {vista==='rentabilidad'&&admin&&<Margen key={key} d={d} jobs={jobs} grupos={grupos} clave={key}/>}
 {vista==='gerencia'&&<>
 <div className="kpis98">{fichas.map(([t,n,v,tipo])=><Link key={t} to={url(v,key,tipo)}><span>{t}</span><b>{n}</b></Link>)}</div>
 <div className="cols98"><section className="fin98"><h2>Compras y costos</h2>{[['Compras con IGV',soles(s.compras)],['Pendiente de pago',soles(s.saldo)],['Costo real registrado',soles(s.real)],['Real menos estimado',soles(s.desvio)]].map(([t,n])=><div key={t}>{t}<strong>{n}</strong></div>)}<p>{s.conCosto} de {jobs.length} órdenes con costo real · {s.pares} con estimación comparable. Las compras se muestran por separado.</p></section>
 {bandeja}</div>{ordenes}</>}
 {vista==='alertas'&&<><div className="filtros98"><select aria-label="Tipo de alerta" value={f} onChange={e=>elegir(key,e.target.value,mias)}><option value="">Todos los tipos</option>{['Retrasos','Bloqueos','Faltantes','En compra','Revisar','Reposición'].map(t=><option key={t}>{t}</option>)}</select>
 {session&&<button aria-pressed={mias} onClick={()=>elegir(key,f,!mias)}>Solo las mías</button>}</div>
 <p>Los faltantes se calculan por orden, descontando reservas propias, stock libre y pedidos vinculados. La reposición general solo aparece en la vista global.</p>{bandeja}</>}
 {vista==='traza'&&<>{ordenes}<section className="panel90"><h2>Historial del proyecto · {eventos.length}</h2>
 {!eventos.length&&<p>Sin movimientos vinculados.</p>}
 {eventos.slice(0,limite).map((e,i)=><Link className="evento98" key={i} to={e.to}><small>{fecha(e.at)}</small><div><b>{e.titulo}</b><small>{[e.detalle,e.by].filter(Boolean).join(' · ')}</small></div>→</Link>)}
 {limite<eventos.length&&<button className="light90" onClick={()=>L(limite+25)}>Mostrar más</button>}</section></>}
 </main>
}
