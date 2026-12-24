import {vistas101,elegir101,prioridades101,nombres101} from './puesto101'
import './puesto101.css'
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
const extras=[...(area==='admin'?[['Validación','/piloto','clipboard-list'],['Panel gerencial','/gerencia','layout-grid'],['Rentabilidad','/rentabilidad','shopping-cart']]:[]),['Gantt','/gantt','calendar-days'],['Centro de alertas','/alertas','triangle-alert'],['Trazabilidad','/traza','clock'],['Seguimiento','/seguimiento','clipboard-list'],['Proyectos','/proyectos','clipboard-list'],['Proyectos de diseño','/diseno','clipboard-list'],['Modelos de diseño','/modelos','box'],['Listas por norma','/checklists','circle-check'],['Actividad','/actividad','clock'],['Revisión de datos','/revision','circle-check'],['Escanear QR','/almacen/escanear','scan-line'],['Edición rápida','/edicion','pencil'],['Equipo y accesos','/equipo','sliders-horizontal']].filter(x=>x[1]!=="/edicion"||["admin","editor","almacen"].includes(area))
function Icon({n,size=19}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{__html:icons[n]||icons.box}}/>}
const pref='eo:inicio101:'+JSON.stringify([team,session?.id,area])
function vista(){
 try{return elegir101(area,localStorage.getItem(pref))}catch{return elegir101(area,null)}
}
function usePuesto(){
 const [puesto,P]=useState(vista)
 useEffect(()=>{
  const change=e=>P(e.detail)
  window.addEventListener('puesto101',change)
  return ()=>window.removeEventListener('puesto101',change)
 },[])
 return puesto
}
function elige(puesto){
 try{localStorage.setItem(pref,puesto)}catch{}
 window.dispatchEvent(new CustomEvent('puesto101',{detail:puesto}))
}
const purchase='/pedidos?estado='
const date=s=>s?new Date(s+'T12:00:00Z').toLocaleDateString('es-PE',{day:'numeric',month:'short',timeZone:'America/Lima'}):'Sin fecha'
const cash=n=>n.toLocaleString('es-PE',{style:'currency',currency:'PEN'})
const route=t=>'/planta/'+t.op+'?tarea='+t.id
function Search({data,close,menu,orden}){
 const [q,Q]=useState('')
 const nav=[...orden,...extras].filter(([,to])=>to!=='/actividad'||area==='admin')
 const list=[...nav,...(data.projects94||[]).map(x=>[x.codigoOp+" · "+x.nombre,"/proyectos?buscar="+encodeURIComponent(x.codigoOp),"clipboard-list",x.cliente]),...data.mats.map(m=>[m.nombre,'/almacen/'+m.id,'package',['Material',m.ubicacion,...m.stock.map(s=>s.color)].filter(Boolean).join(' · ')]),
 ...(data.products87||[]).map(p=>[p.sku+' · '+(p.versions.at(-1)||p.draft).name,'/productos/'+p.id,'box','Producto']),
 ...(data.production86||[]).map(o=>[o.code+' · '+o.product,'/produccion/'+o.id,'clipboard-list','Producción · '+o.project]),
 ...data.orders.map(p=>[ref(p)+' · '+(p.proyecto||'Reposición'),'/pedidos/'+p.id,'shopping-cart',['Compras',p.op,...p.lineas.map(x=>x.material)].filter(Boolean).join(' · ')])]
 const hits=q.trim()?list.filter(([label,,,more])=>norm(label+' '+(more||'')).includes(norm(q))).slice(0,30):nav
 return <><div><Icon n="search"/><input autoFocus={!menu} onKeyDown={e=>{if(e.key==='Enter'&&q.trim())e.currentTarget.closest('dialog').querySelector('a')?.click()}} value={q} onChange={e=>Q(e.target.value)} placeholder="Buscar material, producto, OP o pedido" aria-label="Buscar en la plataforma"/><button aria-label="Cerrar" onClick={close}><Icon n="x"/></button></div>
 {!q.trim()&&<h2>Todos los módulos</h2>}
 {hits.map(([label,to,n,desc])=><Link onClick={close} key={to} to={to}><Icon n={n}/><span>{label}<small>{desc||'Navegación'}</small></span></Link>)}{!hits.length&&<p>Sin resultados. Prueba con otra palabra o código.</p>}</>
}
export function Shell({data}){
 const {pathname}=useLocation(),dialog=useRef(null),[active,A]=useState(false)
 const [menu,M]=useState(false),puesto=usePuesto()
 const prioridad={almacen:[1,2,4,3,5],compras:[2,1,4,3,5],produccion:[4,3,5,1,2],planta:[5,4,3,1,2],gerencia:[4,2,5,1,3]}
 const orden=[0,...(prioridad[puesto]||[1,2,3,4,5])].map(i=>modules[i])
 const extra=extras.filter(([,to])=>to!=='/actividad'||area==='admin')
 const current=extra.find(([,to])=>pathname===to)||modules.find(([,to])=>pathname.startsWith(to))||modules[2]
 const open=(menu=false)=>{M(menu===true);A(true);dialog.current.showModal()}
 const close=()=>dialog.current?.close()
 useEffect(()=>{const key=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
 const nav=([label,to,n])=><Link key={to} to={to} aria-current={current[1]===to?'page':undefined}><Icon n={n}/><span>{label}</span></Link>
 return <><header className="rail90">
 <Link className="brand90" to="/inicio"><span className="mark90"><i/><i/><i/></span><strong>Estilo Oficina<small>OPERACIONES</small></strong></Link>
 <small className="label90">GESTIÓN</small><nav aria-label="Módulos">{orden.map(nav)}</nav>
 <div className="tools90"><small className="label90">HERRAMIENTAS</small>{extra.map(nav)}</div>
 <footer><span>V11.5</span> Entorno de prueba</footer></header>
 <div className="top90"><b><span>Estilo Oficina</span><i>/</i>{current[0]}</b>
 <button onClick={open} aria-label="Buscar o ir a otro módulo"><Icon n="search" size={17}/><span>Buscar en la plataforma</span><kbd>⌘ K</kbd></button>
 <Avisos data={data}/><Link to="/equipo" className="person90"><strong>{(session?.id||'EO').slice(0,2).toUpperCase()}</strong><span>{team?session.id:'Entrar al equipo'}<small>{team?profiles[area][0]:'V11.5 · Pruebas'}</small></span></Link>
 <button className="menu90" aria-label="Herramientas" onClick={()=>open(true)}><Icon n="menu"/></button>
 </div>
 <dialog className="find90" ref={dialog} onClose={()=>A(false)} onClick={e=>{if(e.target===dialog.current)close()}} aria-label="Buscador y herramientas">{active&&<Search menu={menu} orden={orden} data={data} close={close}/>}</dialog></>
}
function metric([n,label,count,desc,to,color]){
 return <Link key={label} className="metric90" to={to} style={{'--tone':color}}><span><Icon n={n}/>{label}</span><strong>{count}</strong><small>{desc}</small><Icon n="arrow-up-right" size={17}/></Link>
}
function Row({to,label,n,icon}){
 return <Link className="line90" to={to}><Icon n={icon}/><span>{label}</span><b>{n}</b><Icon n="chevron-right" size={16}/></Link>
}
function Jornada({d,r,puesto}){
 const avisos=avisos98(d,r.jobs)
 const lista=prioridades101(puesto,avisos,session?.id)
 const editar=['admin','editor','almacen'].includes(area)
 const accesos={
 general:[['Nueva OP','/produccion/nueva','plus'],['Escanear','/almacen/escanear','scan-line'],['Seguimiento de OP','/seguimiento','clipboard-list'],['Calendario Gantt','/gantt','calendar-days']],
 almacen:[['Escanear material','/almacen/escanear','scan-line'],['Cargar Excel','/almacen/importaciones','upload'],['Conteo físico','/almacen/movimientos/conteo','boxes'],['Recepciones · '+r.incoming,purchase+'Por recibir','package-check']],
 compras:[['Nueva solicitud','/pedidos/nuevo','plus'],['Por cotizar · '+r.quotes,purchase+'Por cotizar','clipboard-list'],['Por aprobar · '+r.awaiting,purchase+'Por aprobar','circle-check'],['Por recibir · '+r.incoming,purchase+'Por recibir','package-check']],
 produccion:[['Nueva OP','/produccion/nueva','plus'],['Fichas técnicas','/productos','box'],['Seguimiento de OP','/seguimiento','clipboard-list'],['Calendario Gantt','/gantt','calendar-days']],
 planta:[['Agenda del día','/planta','calendar-days'],['En curso · '+r.running.length,'/planta?vista=En curso','clipboard-list'],['Incidencias · '+r.alerts.length,'/planta?vista=Alertas','triangle-alert'],['Calendario Gantt','/gantt','calendar-days']],
 gerencia:[['Panel gerencial','/gerencia','layout-grid'],['Margen por proyecto','/rentabilidad','shopping-cart'],['Control del piloto','/piloto','circle-check'],['Trazabilidad','/traza','history']],
 consulta:[['Inventario','/almacen','warehouse'],['Consultar órdenes','/produccion','clipboard-list'],['Historial por proyecto','/traza','history'],['Calendario Gantt','/gantt','calendar-days']]
 }
 const acciones=accesos[puesto].filter(([,to])=>editar||!['/produccion/nueva','/pedidos/nuevo'].includes(to))
 const tareas=lista.slice(0,3)
 if(puesto==='planta')for(const t of [...r.running,...r.agenda]){
  if(tareas.length>=3)break
  if(t.state!=='Terminada'&&!tareas.some(x=>x.to===route(t)))tareas.push({to:route(t),tipo:t.state,titulo:t.station,detalle:clock(t.start)+' · '+t.worker})
 }
 if(['general','almacen','gerencia'].includes(puesto)&&r.excel.total){
  const fila={tipo:'Almacén',titulo:'Revisar importación',detalle:r.excel.total+' pendientes del Excel',to:'/almacen/importaciones'}
  tareas.splice(Math.max(Math.min(2,tareas.length),tareas.filter(x=>x.persona&&x.persona===session?.id).length),0,fila)
 }
 if(puesto==='compras'&&r.awaiting)tareas.splice(tareas.filter(x=>x.persona&&x.persona===session?.id).length,0,{tipo:'Compras',titulo:'Solicitudes por aprobar',detalle:r.awaiting+' por revisar',to:purchase+'Por aprobar'})
 return <section className="jornada101" aria-label="Accesos y prioridades">
 <div className="atajos101">{acciones.map(([title,to,ic])=><Link key={to} to={to}><Icon n={ic}/>{title}<Icon n="arrow-up-right" size={16}/></Link>)}</div>
 <div className="cola101"><div><h2>Atención prioritaria</h2><Link to="/alertas">Todas las alertas · {avisos.length} →</Link></div>
 {tareas.length?tareas.slice(0,3).map(a=><Link key={a.to} to={a.to}><b data-tipo={a.tipo}>{a.tipo}</b><span><strong>{a.j?.o.code&&a.j.o.code+' · '}{a.titulo}</strong><small>{a.detalle}</small></span>{a.persona&&a.persona===session?.id&&<em>Para mí</em>}<Icon n="chevron-right" size={16}/></Link>):<p>Sin prioridades abiertas en esta vista.</p>}</div>
 </section>
}
export function Overview(){
 const puesto=usePuesto(),vistas=vistas101(area)
 const [,refresh]=useState(0)
 useEffect(()=>{const t=setInterval(()=>refresh(x=>x+1),60000);return()=>clearInterval(t)},[])
 const d=db(),{ks}=totals(d),r=inspect(d),[scope,F]=useState('Todas')
 const shown=r.active.filter(x=>scope==='Todas'||(scope==='Con faltantes'?x.short:r.overdue.includes(x)))
 const tasks=r.agenda,completed=tasks.filter(x=>x.state==='Terminada').length,pct=tasks.length?Math.round(completed*100/tasks.length):0
 const almacen=[
  ['boxes','Materiales',d.mats.length,'Catálogo de Almacén','/almacen','#174766'],
  ['file-spreadsheet','Por revisar',r.excel.total,'Importación de Excel','/almacen/importaciones','#ad560f'],
  ['package-check','Reservas',(d.reservas||[]).filter(x=>!x.closed).length,'Reservas abiertas','/almacen/movimientos/reservas','#7252ae'],
  ['package','Por recibir',r.incoming,'Pedidos con entrega pendiente',purchase+'Por recibir','#087463']
 ]
 const compras=[
  ['clipboard-list','Por cotizar',r.quotes,'Solicitudes abiertas',purchase+'Por cotizar','#174766'],
  ['circle-check','Por aprobar',r.awaiting,'Con propuesta',purchase+'Por aprobar','#ad560f'],
  almacen[3],
  ['triangle-alert','Retrasos',avisos98(d,r.jobs).filter(x=>x.tipo==='Retrasos'&&x.area==='compras').length,'Entregas de proveedor','/alertas?tipo=Retrasos','#9b342c']
 ]
 const planta=[
  ['calendar-days','Agenda',tasks.length,'Turnos de hoy','/planta','#174766'],
  ['triangle-alert','Incidencias',r.alerts.length,'Turnos por revisar','/planta?vista=Alertas','#ad560f'],
  ['clipboard-list','En curso',r.running.length,'Turnos activos','/planta?vista=En curso','#7252ae'],
  ['circle-check','Terminados',completed,'Turnos de hoy','/planta','#087463']
 ]
 const issues=r.issues.length+r.excel.total
 const heading=new Date(r.today+'T12:00:00Z').toLocaleDateString('es-PE',{weekday:'long',day:'numeric',month:'long',timeZone:'America/Lima'})
 return <main className="hub90">
 <div className="head90"><div><div className="eyebrow90">{heading}</div><h1>Resumen de operaciones</h1></div>
 <label className="vista101">Vista de inicio{vistas.length===1?<b>{nombres101[puesto]}</b>:<select value={puesto} onChange={e=>elige(e.target.value)}>{vistas.map(v=><option key={v} value={v}>{nombres101[v]}</option>)}</select>}</label></div>
 <Jornada d={d} r={r} puesto={puesto}/>
 {area==='admin'&&puesto!=='gerencia'&&<div className="pistas101"><Link to="/gerencia">Panel gerencial →</Link><Link to="/piloto">Control del piloto →</Link><Link to="/traza">Trazabilidad →</Link></div>}
 <section className="metrics90">{({almacen,compras,planta}[puesto]||[
 ['clipboard-list','OP abiertas',r.active.length,r.overdue.length+' con entrega vencida','/produccion','#174766'],
 ['package-x','Faltantes',r.active.filter(j=>!j.o.closed&&j.short).length,'OP con material por resolver','/produccion?faltantes=1','#ad560f'],
 ['shopping-cart','Por aprobar',r.awaiting,'Solicitudes de compra',purchase+'Por aprobar','#7252ae'],
 ['calendar-days','En curso',r.running.length,r.alerts.length+' turnos con incidencias','/planta?vista=En curso','#087463']
 ]).map(metric)}</section>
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
 <section className="panel90"><div className="spread90"><h2>Datos del equipo</h2>{area==="admin"&&<Link className="more90" to="/actividad">Actividad →</Link>}</div><p>{d.mats.length} materiales · {(d.products87||[]).filter(p=>p.versions.length).length} productos publicados</p><p>{d.imports.find(x=>!x.undone)?.name||'Sin Excel activo'}</p><Link className="more90" to="/revision">Revisar datos · {issues} →</Link></section>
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
