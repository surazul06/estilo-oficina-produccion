import {Avisos} from './Avisos99'
import './sistema99.css'
import {avisos98} from './gestion98'
import {useState,useRef,useEffect} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {clock} from '../server/plant89.mjs'
import {team,session} from './session81'
import {area} from './sesion'
import {profiles} from './Access90'
import {db,totals} from './api'
import {inspect} from './overview90'
import {ref} from './purchasing85'
import {Readiness} from './Review91'
import icons from './ico.json'
const modules=[['Inicio','/inicio','layout-grid'],['Almacén','/almacen','warehouse'],['Compras','/pedidos','shopping-cart'],['Productos','/productos','box'],['Producción','/produccion','clipboard-list'],['Planta','/planta','calendar-days']]
const extras=[...(area==='admin'?[['Validación','/piloto','clipboard-list'],['Panel gerencial','/gerencia','layout-grid'],['Rentabilidad','/rentabilidad','shopping-cart']]:[]),['Gantt','/gantt','calendar-days'],['Centro de alertas','/alertas','triangle-alert'],['Trazabilidad','/traza','clock'],['Seguimiento','/seguimiento','clipboard-list'],['Proyectos','/proyectos','clipboard-list'],['Actividad','/actividad','clock'],['Revisión de datos','/revision','circle-check'],['Escanear QR','/almacen/escanear','scan-line'],['Edición rápida','/edicion','pencil'],['Equipo y accesos','/equipo','sliders-horizontal']].filter(x=>x[1]!=="/edicion"||["admin","editor","almacen"].includes(area))
function Icon({n,size=19}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{__html:icons[n]||icons.box}}/>}
const purchase='/pedidos?estado='
const date=s=>s?new Date(s+'T12:00:00Z').toLocaleDateString('es-PE',{day:'numeric',month:'short',timeZone:'America/Lima'}):'Sin fecha'
const cash=n=>n.toLocaleString('es-PE',{style:'currency',currency:'PEN'})
const route=t=>'/planta/'+t.op+'?tarea='+t.id
function Search({data,close}){
 const [q,Q]=useState('')
 const list=[...modules,...extras,...(data.projects94||[]).map(x=>[x.codigoOp+" · "+x.nombre,"/proyectos?buscar="+encodeURIComponent(x.codigoOp),"clipboard-list",x.cliente]),...data.mats.map(m=>[m.nombre,'/almacen/'+m.id,'package',['Material',m.ubicacion,...m.stock.map(s=>s.color)].filter(Boolean).join(' · ')]),
 ...(data.products87||[]).map(p=>[p.sku+' · '+(p.versions.at(-1)||p.draft).name,'/productos/'+p.id,'box','Producto']),
 ...(data.production86||[]).map(o=>[o.code+' · '+o.product,'/produccion/'+o.id,'clipboard-list','Producción · '+o.project]),
 ...data.orders.map(p=>[ref(p)+' · '+(p.proyecto||'Reposición'),'/pedidos/'+p.id,'shopping-cart',['Compras',p.op,...p.lineas.map(x=>x.material)].filter(Boolean).join(' · ')])]
 const hits=list.filter(([label,,,more])=>norm(label+' '+(more||'')).includes(norm(q))).slice(0,15)
 return <><div><Icon n="search"/><input autoFocus value={q} onChange={e=>Q(e.target.value)} placeholder="Buscar material, producto, OP o pedido" aria-label="Buscar en la plataforma"/><button aria-label="Cerrar" onClick={close}><Icon n="x"/></button></div>
 {hits.map(([label,to,n,desc])=><Link onClick={close} key={to} to={to}><Icon n={n}/><span>{label}<small>{desc||'Navegación'}</small></span></Link>)}{!hits.length&&<p>Sin resultados. Prueba con otra palabra o código.</p>}</>
}
export function Shell({data}){
 const {pathname}=useLocation(),dialog=useRef(null),[active,A]=useState(false)
 const extra=extras
 const current=extra.find(([,to])=>pathname===to)||modules.find(([,to])=>pathname.startsWith(to))||modules[2]
 const open=()=>{A(true);dialog.current.showModal()}
 const close=()=>dialog.current?.close()
 useEffect(()=>{const key=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
 const nav=([label,to,n])=><Link key={to} to={to} aria-current={current[1]===to?'page':undefined}><Icon n={n}/><span>{label}</span></Link>
 return <><header className="rail90">
 <Link className="brand90" to="/inicio"><span className="mark90"><i/><i/><i/></span><strong>Estilo Oficina<small>OPERACIONES</small></strong></Link>
 <small className="label90">GESTIÓN</small><nav aria-label="Módulos">{modules.map(nav)}</nav>
 <div className="tools90"><small className="label90">HERRAMIENTAS</small>{extra.map(nav)}</div>
 <footer><span>V10.0</span> Entorno de prueba</footer></header>
 <div className="top90"><b><span>Estilo Oficina</span><i>/</i>{current[0]}</b>
 <button onClick={open} aria-label="Buscar o ir a otro módulo"><Icon n="search" size={17}/><span>Buscar en la plataforma</span><kbd>⌘ K</kbd></button>
 <Avisos data={data}/><Link to="/equipo" className="person90"><strong>{(session?.id||'EO').slice(0,2).toUpperCase()}</strong><span>{team?session.id:'Entrar al equipo'}<small>{team?profiles[area][0]:'V10.0 · Pruebas'}</small></span></Link>
 <button className="menu90" aria-label="Herramientas" onClick={open}><Icon n="menu"/></button>
 </div>
 <dialog className="find90" ref={dialog} onClose={()=>A(false)} onClick={e=>{if(e.target===dialog.current)close()}} aria-label="Buscador y herramientas">{active&&<Search data={data} close={close}/>}</dialog></>
}
function metric([n,label,count,desc,to,color]){
 return <Link key={label} className="metric90" to={to} style={{'--tone':color}}><span><Icon n={n}/>{label}</span><strong>{count}</strong><small>{desc}</small><Icon n="arrow-up-right" size={17}/></Link>
}
function Row({to,label,n,icon}){
 return <Link className="line90" to={to}><Icon n={icon}/><span>{label}</span><b>{n}</b><Icon n="chevron-right" size={16}/></Link>
}
export function Overview(){
 const [,refresh]=useState(0)
 useEffect(()=>{const t=setInterval(()=>refresh(x=>x+1),60000);return()=>clearInterval(t)},[])
 const d=db(),{ks}=totals(d),r=inspect(d),[scope,F]=useState('Todas')
 const shown=r.active.filter(x=>scope==='Todas'||(scope==='Con faltantes'?x.short:r.overdue.includes(x)))
 const tasks=r.agenda,completed=tasks.filter(x=>x.state==='Terminada').length,pct=tasks.length?Math.round(completed*100/tasks.length):0
 const issues=r.issues.length+r.excel.total
 const heading=new Date(r.today+'T12:00:00Z').toLocaleDateString('es-PE',{weekday:'long',day:'numeric',month:'long',timeZone:'America/Lima'})
 return <main className="hub90">
 <div className="head90"><div><div className="eyebrow90">{heading}</div><h1>Resumen de operaciones</h1></div>
 <div>{['admin','editor','almacen'].includes(area)&&<Link className="go90" to="/produccion/nueva"><Icon n="plus" size={17}/>Nueva OP</Link>}<Link className="light90" to="/almacen/escanear"><Icon n="scan-line"/>Escanear</Link></div></div>
 <div className="atajos98">{area==="admin"&&<Link to="/piloto">Control del piloto →</Link>}{area==="admin"&&<Link to="/gerencia">Panel gerencial →</Link>}<Link to="/alertas">Alertas · {avisos98(d,r.jobs).length} →</Link><Link to="/traza">Trazabilidad →</Link><Link to="/gantt">Gantt →</Link></div>
 <section className="metrics90">{[
 ['clipboard-list','OP abiertas',r.active.length,r.overdue.length+' con entrega vencida','/produccion','#174766'],
 ['package-x','Faltantes',r.active.filter(j=>j.short).length,'OP con material por resolver','/alertas','#ad560f'],
 ['shopping-cart','Por aprobar',r.awaiting,'Solicitudes de compra',purchase+'Por aprobar','#7252ae'],
 ['calendar-days','En curso',r.running.length,r.alerts.length+' turnos con incidencias','/planta?vista=En curso','#087463']
 ].map(metric)}</section>
 <div className="layout90"><div>
 <section className="panel90"><div className="spread90"><h2>Órdenes abiertas</h2><select value={scope} onChange={e=>F(e.target.value)} aria-label="Filtrar órdenes">{['Todas','Con faltantes','Vencidas'].map(v=><option key={v}>{v}</option>)}</select></div>
 {shown.length>0&&<div className="job90 labels90"><span>Proyecto y orden</span><span>Materiales</span><span>Planta</span><span>Entrega</span></div>}
 {shown.slice(0,6).map(({o,percent,turns,finished,short})=><Link className="job90" key={o.id} to={'/produccion/'+o.id}><span><b>{o.code} · {o.project}</b><small>{o.product}</small></span><span className={short?'warn90':''}><b>{percent} %</b><progress max="100" value={percent}/><small>{short?'Por resolver':'Cobertura'}</small></span><span>{turns.length?finished+' / '+turns.length:'Sin turno'}<small>Operaciones</small></span><span className={o.due&&o.due<r.today?'warn90':''}>{date(o.due)}<small>Entrega</small></span></Link>)}
 {!shown.length&&<div className="empty90"><Icon n="clipboard-list" size={34}/><h3>{r.active.length?'Sin coincidencias':'Sin órdenes abiertas'}</h3><p>{r.active.length?'Elige otro filtro para consultar las órdenes.':'Las órdenes aparecerán aquí al crearlas desde una ficha o desde Producción.'}</p><Link to="/productos">Ver productos →</Link></div>}
 <Link className="more90" to="/seguimiento">Seguimiento por responsable →</Link></section>
 <section className="panel90"><div className="spread90"><h2>Planta hoy</h2><Link to="/planta">Ver calendario →</Link></div>
 <div className="plant90"><div className="ring90" style={{'--pct':pct+'%'}}><strong>{tasks.length?pct+' %':'—'}</strong></div><div><h3>{completed} de {tasks.length} turnos terminados</h3><p>{r.loads.filter(x=>x.used>x.minutes).length} recursos con sobrecarga · Hora de Lima</p></div></div>
 {tasks.slice(0,5).map(t=><Link className="line90" key={t.id} to={route(t)}><b>{clock(t.start)}</b><span>{t.station} · {t.worker}</span><small>{t.state}</small></Link>)}
 </section></div><aside>
 <section className="panel90"><h2>Pendientes</h2>
 <Row icon="clipboard-list" label="Seguimiento de órdenes" n={r.active.length} to="/seguimiento"/>
 <Row icon="clipboard-list" label="Proyectos" n={d.projects94?.length||0} to="/proyectos"/>
 <Row icon="file-spreadsheet"  label="Revisiones de Excel" n={r.excel.total} to="/almacen/importaciones"/>
 <Row icon="shopping-cart" label="Por cotizar" n={r.quotes} to={purchase+'Por cotizar'}/>
 <Row icon="package-check" label="Por recibir" n={r.incoming} to={purchase+'Por recibir'}/>
 <Row icon="triangle-alert" label="Incidencias de planta" n={r.alerts.length} to="/planta?vista=Alertas"/>
 <Row icon="circle-alert" label="Cruces por revisar" n={r.issues.length} to="/revision"/></section>
 {area==='admin'&&<Link className="money90" to="/resumen"><span>Saldo por pagar <Icon n="arrow-up-right"/></span><strong>{cash(ks.reduce((s,k)=>s+Math.max(0,k.pendiente),0))}</strong><small>Compras aprobadas · Incluye IGV</small></Link>}
 <section className="panel90"><div className="spread90"><h2>Datos del equipo</h2><Link className="more90" to="/actividad">Actividad →</Link></div><p>{d.mats.length} materiales · {(d.products87||[]).filter(p=>p.versions.length).length} productos publicados</p><p>{d.imports.find(x=>!x.undone)?.name||'Sin Excel activo'}</p><Link className="more90" to="/revision">Revisar datos · {issues} →</Link></section>
 </aside></div></main>
}
export function Audit(){
 const d=db();totals(d)
 const {issues,excel}=inspect(d)
 return <main className="hub90"><div className="head90"><div><div className="eyebrow90">Control interno</div><h1>Revisión de datos</h1></div><Link className="light90" to="/inicio">Volver al inicio</Link></div>
 {area==="admin"&&<Readiness d={d} excel={excel} issues={issues}/>}
 <section className="panel90"><h2>Importaciones de Almacén</h2><Row to="/almacen/importaciones" n={excel.total} icon="file-spreadsheet" label="Pendientes del Excel"/><p>{excel.balances.length} saldos · {excel.tools.length} herramientas · {excel.lengths.length} largos · {excel.omitted.length} omisiones</p></section>
 <section className="panel90"><h2>Cruces entre módulos · {issues.length}</h2><p>Se revisan conteos, reservas, piezas, materiales de fichas vigentes, recepciones, pagos y referencias de OP. Abre cada registro para verificarlo. La revisión no altera los datos.</p>
 {!issues.length&&<div className="empty90"><Icon n="circle-check" size={30}/>Sin diferencias en los controles ejecutados.</div>}
 {issues.map((x,i)=><Link className="line90" key={i} to={x.to}><Icon n="circle-alert"/><span><b>{x.group} · {x.label}</b><small>{x.message}</small></span><Icon n="chevron-right"/></Link>)}</section></main>
}
