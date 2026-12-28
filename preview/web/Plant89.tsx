import {useState,useEffect} from 'react'
import {Link,useParams,useSearchParams} from 'react-router-dom'
import qr from 'qrcode-generator'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {api,db,totals} from './api'
import {rol,area} from './sesion'
import {coverage} from './coverage86'
import {lima,replay,clock,loads,flags,compare} from '../server/plant89.mjs'
const admin=rol==='admin',edit=admin||area==='editor'||area==='planta'
const date=s=>s?s.split('-').reverse().join('/'):'Sin fecha'
const money=n=>n==null?'Pendiente':'S/ '+n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})
const add=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10)
const dow=s=>new Date(s+'T12:00:00Z').getUTCDay()
const weekdays=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb']
const when=s=>new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
const fields=e=>Object.fromEntries([...new FormData(e.currentTarget)].map(([k,v])=>[k,v.trim()]))
const route=t=>'/planta/'+t.op+'?tarea='+t.id
const title={plan:'Programación',edit:'Reprogramación',cancel:'Anulación',start:'Inicio',log:'Avance',resume:'Reanudación',block:'Bloqueo',cost:'Costos reales',capacity:'Capacidad'}
function Badge({t}){return <span className={'badge89 '+(t.state==='Terminada'?'green89':t.state==='Bloqueada'?'red89':'')}>{t.state}</span>}
export function Plant(){
 const {id}=useParams(),[params,change]=useSearchParams(),[error,E]=useState(''),[now,N]=useState(lima())
 useEffect(()=>{const timer=setInterval(()=>N(lima()),30000);return()=>clearInterval(timer)},[])
 const d=db();totals(d)
 const state=replay(d),ops=d.production86||[],o=ops.find(x=>x.id===id),today=now.slice(0,10)
 async function send(data,done?){
  E('')
  try{
   const e=await api('/api/planta',{method:'POST',body:JSON.stringify({...data,op:id})})
   done?.(e)
  }catch(e){E(e.message);window.scrollTo(0,0)}
 }
 const ctx={d,state,ops,o,today,now,params,change,send}
 return <main className="buy85 plant89">
 {error&&<div role="alert" className="error85">{error}<button onClick={()=>E('')}>Cerrar</button></div>}
 {!id?<Calendar {...ctx}/>:o?<Work {...ctx}/>:<Link to="/planta">Volver al calendario</Link>}
 </main>
}
function Calendar(ctx){
 const {state,ops,today,now,params,change,d}=ctx
 const [q,Q]=useState('')
 const raw=params.get('dia'),day=raw&&/^\d{4}-\d\d-\d\d$/.test(raw)&&Number.isFinite(Date.parse(raw))?raw:today
 const tab=params.get('vista')||'Agenda'
 function set(date,view=tab){if(view!==tab)Q('');if(date)change({dia:date,vista:view})}
 const start=add(day,-((dow(day)+6)%7)),week=Array.from({length:7},(_,i)=>add(start,i))
 const tasks=state.tasks.filter(x=>x.state!=='Anulada').sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)
 const get=t=>ops.find(x=>x.id===t.op)
 const match=t=>norm([get(t).code,get(t).project,t.worker,t.station,t.machine].join(' ')).includes(norm(q))
 const items=tasks.filter(t=>t.date===day&&match(t))
 const alertTasks=tasks.filter(t=>flags(t,get(t),now).length&&t.state!=='Terminada')
 const pending=ops.filter(o=>!tasks.some(t=>t.op===o.id))
 const overload=week.flatMap(s=>loads(state,s).filter(x=>x.used>x.minutes).map(x=>({...x,date:s})))
 const late=pending.filter(o=>o.due&&o.due<=today)
 const alertCount=alertTasks.length+overload.length+late.length
 return <>
 <div className="head85"><div><h1>Control de planta</h1><p>Turnos, recursos y avances · Hora de Lima</p></div><div className="strip85"><Link className="soft85" to="/gantt">Ver Gantt</Link><Link className="soft85" to="/almacen/escanear">Escanear QR</Link><button className="primary85" onClick={()=>set(day,'Órdenes')}>{admin?'Programar OP':'Ver órdenes'}</button></div></div>
 <div className="metrics85">{[['Turnos del día',tasks.filter(t=>t.date===day).length,'Agenda'],['En curso ahora',tasks.filter(t=>t.state==='En curso').length,'En curso'],['Sin programar',pending.length,'Pendientes'],['Alertas',alertCount,'Alertas']].map(([label,n,v])=><button key={v} aria-pressed={tab===v} onClick={()=>set(day,v)}>{label}<strong>{n}</strong></button>)}</div>
 <div className="nav88">{['Agenda','Órdenes','En curso','Capacidad','Alertas'].map(v=><button key={v} aria-pressed={tab===v} onClick={()=>set(day,v)}>{v}</button>)}</div>
 {['Agenda','Capacidad','Alertas'].includes(tab)&&<section className="box85">
 <div className="between85"><div className="strip85"><button className="soft85" aria-label="Semana anterior" onClick={()=>set(add(day,-7))}>←</button><button className="soft85" onClick={()=>set(today)}>Hoy</button><button className="soft85" aria-label="Semana siguiente" onClick={()=>set(add(day,7))}>→</button></div><input aria-label="Día de planta" type="date" value={day} onChange={e=>set(e.target.value)}/></div>
 <div className="week89">{week.map(s=><button key={s} aria-pressed={day===s} onClick={()=>set(s)}><span>{weekdays[dow(s)]}</span><strong>{s.slice(-2)}</strong><small>{tasks.filter(t=>t.date===s).length} <i>{tasks.filter(t=>t.date===s).length===1?'turno':'turnos'}</i></small>{overload.some(x=>x.date===s)&&<b>!</b>}</button>)}</div></section>}
 {tab==='Agenda'&&items.length>0&&<Timeline items={items} get={get}/>}
 {tab==='Capacidad'?<Capacity {...ctx} day={day}/>:<>
 <input type="search" placeholder={['Órdenes','Pendientes'].includes(tab)?'Buscar OP, proyecto o producto':'Buscar OP, proyecto, estación o recurso'} value={q} onChange={e=>Q(e.target.value)}/>
 {['Órdenes','Pendientes'].includes(tab)?<>
 <div className="between85"><h2>{tab==='Pendientes'?'Órdenes sin programar':'Órdenes de producción'}</h2><Link to="/produccion">Ir a Producción →</Link></div>
 {tab==='Pendientes'&&!pending.length&&<p>No hay órdenes pendientes de programación.</p>}{!ops.length&&<p>Crea una OP desde Productos o Producción para programar el primer turno.</p>}
 <div className="cards87">{(tab==='Pendientes'?pending:[...pending,...ops.filter(x=>!pending.includes(x))]).filter(o=>norm([o.code,o.project,o.product].join(' ')).includes(norm(q))).map(o=>{
 const batch=tasks.filter(t=>t.op===o.id),mat=coverage(d,o)
 return <Link className="box85" key={o.id} to={'/planta/'+o.id+'?dia='+day}><small>{o.code} · {o.project}</small><h2>{o.product}</h2><p>Entrega · {date(o.due)} · Materiales {mat.percent} %</p><b>{batch.length?batch.filter(x=>x.state==='Terminada').length+' de '+batch.length+' operaciones terminadas':'Sin programar'} →</b></Link>})}</div></>:<>
 {tab==='Alertas'&&<><h2>Sobrecarga de la semana</h2>{overload.map(x=><button key={x.id+x.date} className="need85" onClick={()=>set(x.date,'Capacidad')}>{date(x.date)} · {x.label} · {x.used-x.minutes} min de exceso →</button>)}{!overload.length&&<p>Sin excesos de capacidad esta semana.</p>}{late.map(o=><Link key={o.id} className="need85" to={'/planta/'+o.id}>{o.code} · Entrega {date(o.due)} · Sin programación →</Link>)}<h2>Turnos con incidencias · Todas las fechas</h2></>}
 <div className="grid85"><section>{(tab==='Alertas'?alertTasks.filter(match):tab==='En curso'?tasks.filter(t=>t.state==='En curso'&&match(t)):items).map(t=><Link key={t.id} className="box85" to={route(t)}><div className="between85"><b>{date(t.date)} · {clock(t.start)} – {clock(t.start+t.duration)}</b><Badge t={t}/></div><h2>{t.station} · {get(t).code}</h2><p>{get(t).project} · {t.worker} · {t.machine||'Manual'}</p><progress max={t.target} value={t.units}/><div className="between85">{t.units} / {t.target} ud <span className="red89">{flags(t,get(t),now).join(' · ')}</span>Ver operación →</div></Link>)}
 {!(tab==='Alertas'?alertTasks.filter(match):tab==='En curso'?tasks.filter(t=>t.state==='En curso'&&match(t)):items).length&&<div className="box85"><h2>Sin turnos para esta selección</h2><p>Consulta las órdenes para revisar su programación.</p><button className="soft85" onClick={()=>set(day,'Órdenes')}>Ver órdenes</button></div>}</section>
 <aside className="box85"><h2>Capacidad · {date(day)}</h2><Load state={state} day={day}/><button className="soft85" onClick={()=>set(day,'Capacidad')}>Revisar capacidad</button></aside></div>
 </>}</>}
 </>
}
function Timeline({items,get}){
 const first=Math.floor(Math.min(...items.map(t=>t.start))/60)*60
 const last=Math.ceil(Math.max(...items.map(t=>t.start+t.duration))/60)*60
 const pct=x=>100*x/(last-first)+'%'
 return <section className="box85 gantt89"><div className="between85"><h2>Secuencia del día</h2><small>Horario programado · {clock(first)} a {clock(last)}</small></div>
 <div className="track89"><b>Estación / OP</b><div className="axis89">{Array.from({length:5},(_,i)=><small key={i}>{clock(first+(last-first)*i/4)}</small>)}</div></div>
 {items.map(t=><Link className="track89" key={t.id} to={route(t)}><span>{t.station} · {get(t).code}<small>{t.worker} · {t.machine||'Manual'}</small></span>
 <div className="rail89"><span title={clock(t.start)+' – '+clock(t.start+t.duration)} data-status={t.state} style={{left:pct(t.start-first),width:pct(t.duration)}}>{clock(t.start)} · {t.state}</span></div></Link>)}</section>
}
function Load({state,day}){
 const rows=loads(state,day)
 return <>{!rows.length&&<p>Sin recursos asignados. Se proponen 480 minutos por persona o máquina al programar.</p>}{rows.map(x=><article key={x.id}>
 <div className="between85"><b>{x.label}</b><span>{x.used} / {x.minutes} min</span></div>
 <progress value={Math.min(x.used,x.minutes)} max={x.minutes||1}/><small>{x.type} · {x.custom?'Configurada':'8 h de referencia'}</small>
 {x.used>x.minutes&&<strong className="red89">Exceso de {x.used-x.minutes} min</strong>}
 {x.tasks.map(t=><Link key={t.id} className="need85" to={route(t)}>{clock(t.start)} · {t.station} →</Link>)}</article>)}</>
}
function Capacity({day,state,send}){
 return <div className="grid85"><section className="box85"><h2>Disponibilidad · {date(day)}</h2><Load state={state} day={day}/></section>
 {admin&&<form key={day} className="box85" onSubmit={e=>{e.preventDefault();const f=fields(e);send({kind:'capacity',type:f.type,label:f.label,minutes:+f.minutes,date:day})}}>
 <h2>Capacidad del día</h2><p>Usa el mismo nombre del turno. Cero indica indisponibilidad. El exceso genera una alerta.</p>
 <label>Tipo<select name="type"><option>Persona</option><option>Máquina</option></select></label>
 <label>Nombre o código<input required name="label" list="resources89" maxLength={120}/></label><datalist id="resources89">{[...new Set(state.tasks.flatMap(t=>[t.worker,t.machine]).filter(Boolean))].map(x=><option key={x}>{x}</option>)}</datalist>
 <label>Minutos disponibles<input name="minutes" required type="number" min="0" max="1440" defaultValue="480"/></label><button className="primary85">Guardar capacidad</button></form>}</div>
}
function Work(ctx){
 const {d,state,o,params,change,send,today,now}=ctx
 const tasks=state.tasks.filter(x=>x.op===o.id&&x.state!=='Anulada').sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)
 const id=params.get('tarea'),t=tasks.find(x=>x.id===id),day=params.get('dia')||t?.date||today
 const mat=coverage(d,o),stats=compare(d,state,o),mode=params.get('modo')||(!tasks.length&&admin?'nuevo':'')
 function select(x){change({tarea:x.id});window.scrollTo(0,0)}
 return <>
 <Link to={'/planta?dia='+day}>← Calendario de planta</Link>
 <div className="head85"><div><small>{o.code} · {o.project} · Entrega {date(o.due)}</small><h1>{o.product}</h1></div>
 {admin&&<button className="primary85" onClick={()=>change({modo:'nuevo',dia:day})}>＋ Programar operación</button>}</div>
 <div className="box85 between85"><div><b>{tasks.filter(t=>t.state==='Terminada').length} de {tasks.length} {tasks.length===1?'operación terminada':'operaciones terminadas'}</b><p>{stats.planned} min programados · {stats.labor} min de trabajo registrados</p></div><Link to={'/produccion/'+o.id}>Materiales · {mat.percent} % · {mat.delivered?'Entregados':'Ver pendientes'} →</Link></div>
 <div className="nav88">{['Operaciones','Tiempos y costos','Historial'].map((k,i)=><button key={i} aria-pressed={i===0?!['1','2'].includes(mode):mode===String(i)} onClick={()=>change({modo:String(i),dia:day})}>{i===1&&!admin?'Tiempos':k}</button>)}</div>
 {mode==='1'?<Costs {...ctx} stats={stats}/>:mode==='2'?<section className="box85"><h2>Registro de planta</h2>{d.plant89?.filter(e=>e.op===o.id).reverse().map(e=><article key={e.id}><b>{title[e.kind]} · {e.station||state.tasks.find(x=>x.id===e.task)?.station}</b><p>{e.worker&&e.worker+' · '+e.date+' · '+clock(e.start)+' · '+e.duration+' min'}{e.kind==='log'&&e.units+' ud · '+e.minutes+' min · máquina '+e.machineMinutes+' min'} {e.note}</p><small>{e.by} · {when(e.at)}</small></article>)}</section>:
 <div className="grid85">
 <section>
 {admin&&(mode==='nuevo'||mode==='editar'&&t)?<Schedule {...ctx} key={mode+id} day={day} t={mode==='editar'?t:null} select={select}/>:t?<Operation key={t.id+t.state+t.minutes} {...ctx} t={t} mat={mat}/>:<>
 <div className="box85"><h2>Estaciones de trabajo</h2><p>Abre una operación para ver su QR, registrar avances o reportar un bloqueo.</p>
 {id&&!t&&<p role="alert">Esta operación ya no está disponible.</p>}
 {tasks.map(x=><button key={x.id} className="need85" onClick={()=>select(x)}><span><b>{x.station}</b><small>{date(x.date)} · {clock(x.start)} · {x.worker} · {x.machine}</small><progress value={x.units} max={x.target}/>{x.units} / {x.target} ud</span><Badge t={x}/></button>)}</div></>}
 </section>
 <aside className="box85"><h2>Turnos de la OP</h2>
 {!tasks.length&&<p>Sin programación.</p>}
 {tasks.map(x=><button className="need85" key={x.id} aria-pressed={t?.id===x.id} onClick={()=>select(x)}><span>{x.station}<small>{date(x.date)} · {clock(x.start)} · {x.state}</small><small className="red89">{flags(x,o,now).join(' · ')}</small></span>→</button>)}
 <Link className="soft85" to="/almacen/escanear">Escanear QR</Link></aside></div>}
 </>
}
function Schedule({state,o,t,day,send,select}){
 const [date,D]=useState(t?.date||day)
 const names=k=>[...new Set(state.tasks.map(x=>x[k]).filter(Boolean))]
 return <form className="box85" onSubmit={e=>{
  e.preventDefault();const f=fields(e),[h,m]=f.start.split(':').map(Number)
  send({...f,kind:t?'edit':'plan',task:t?.id,target:+f.target,duration:+f.duration,start:h*60+m},x=>select(t||x))
 }}>
 <h2>{t?'Reprogramar turno':'Nueva operación'}</h2><p>La meta corresponde a esta estación. Programa cada turno dentro de un solo día. Para despachar, registra Armado en muebles de un área, Armado melamina y Armado metal en lotes mixtos y Recibido para componentes de terceros.</p>
 <div className="fields85">{[['station','Estación',['Corte','Canteado','Soldadura','Pintura','Armado','Armado melamina','Armado metal','Recibido','Taladrado','Control de calidad','Embalaje']],['worker','Responsable',[]],['machine','Máquina (opcional)',[]]].map(([k,label,options])=><label key={k}>{label}<input list={k+'89'} name={k} required={k!=='machine'} maxLength={120} defaultValue={t?.[k]}/><datalist id={k+'89'}>{[...new Set([...options,...names(k)])].map(s=><option key={s}>{s}</option>)}</datalist></label>)}</div>
 <div className="fields85"><label>Día<input name="date" type="date" value={date} onChange={e=>D(e.target.value)} required/></label><label>Inicio<input type="time" name="start" required defaultValue={t?clock(t.start):'08:00'}/></label>
 <label>Duración (min)<input name="duration" type="number" min="1" max="1440" required defaultValue={t?.duration||60}/></label>
 <label>Meta (ud)<input name="target" type="number" min="1" required defaultValue={t?.target||o.bom87?.units||o.lote104?.cantidad}/></label></div>
 {o.due&&date>o.due&&<p className="red89">El turno será posterior a la entrega prevista.</p>}
 <button className="primary85">Guardar turno</button>
 <details><summary>Ver carga del día seleccionado</summary><Load state={state} day={date}/></details></form>
}
function Tramo({t,run}){
 const [units,U]=useState(''),[minutes,M]=useState(''),resto=t.target-t.units
 return <form data-draft84={!!units||!!minutes} onSubmit={e=>{e.preventDefault();const f=fields(e);run('log',{units:+f.units,minutes:+f.minutes,machineMinutes:+(f.machineMinutes||0),note:f.note})}}>
 <h3>Registrar avance del tramo</h3><p>Faltan {resto} unidades. Registra solo lo nuevo desde el último parte.</p>
 <div className="fields85"><label>Unidades nuevas<input type="number" inputMode="numeric" min="0" max={resto} name="units" value={units} onChange={e=>U(e.target.value)} required/></label>
 <label>Minutos trabajados<input type="number" inputMode="numeric" min="1" max="1440" name="minutes" value={minutes} onChange={e=>M(e.target.value)} required/></label>
 {t.machine&&<label>Minutos de máquina<input type="number" inputMode="numeric" min="0" max="1440" name="machineMinutes" required/></label>}</div>
 <div className="rapido101"><button type="button" onClick={()=>U(String(resto))}>Completar · {resto} ud.</button>{[15,30,60].map(n=><button key={n} type="button" aria-pressed={+minutes===n} onClick={()=>M(String(n))}>{n} min</button>)}</div>
 {+units===resto&&<p role="status">Al guardar se cerrará esta operación.</p>}
 <label>Observación<input name="note" maxLength={120}/></label><button className="primary85">Registrar avance</button></form>
}
function Operation({t,mat,o,send,change,now}){
 const code='EO-OP-'+t.id,a=qr(0,'M');a.addData(code);a.make()
 const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(a.createSvgTag(5,20))
 const run=(kind,x={})=>send({kind,task:t.id,...x},()=>{if(kind==='cancel')change({})})
 const active=t.state==='En curso',start=t.state==='Programada'
 return <section className="box85">
 <div className="between85"><h2>{t.station}</h2><Badge t={t}/></div>
 <p>{date(t.date)} · {clock(t.start)} – {clock(t.start+t.duration)} · {t.worker} · {t.machine||'Manual'}</p>
 <b>{t.units} de {t.target} unidades · {t.minutes} min efectivos</b><progress value={t.units} max={t.target}/>
 <div className="red89">{flags(t,o,now).join(' · ')}</div>
 {edit&&t.state!=='Terminada'&&<>
 {!mat.delivered&&<p className="red89">Almacén tiene entregas pendientes. Verifica el material necesario antes de trabajar.</p>}
 {!active?<form onSubmit={e=>{e.preventDefault();run(start?'start':'resume',fields(e))}}>
 {!mat.delivered&&<label>Motivo para avanzar con entregas pendientes<input required name="note" maxLength={120}/></label>}
 <button className="primary85">{start?'Iniciar operación':'Reanudar operación'}</button></form>:<>
 <Tramo key={JSON.stringify([t.id,t.minutes,t.units])} t={t} run={run}/>
 <Reason label="Reportar bloqueo" run={note=>run('block',{note})}/></>}
 {admin&&start&&<><button className="soft85" onClick={()=>change({modo:'editar',tarea:t.id})}>Reprogramar</button><Reason label="Anular turno" run={note=>run('cancel',{note})}/></>}</>}
 <div className="qr89"><img src={src} alt="QR de operación"/><div><b>{o.code} · {t.station}</b><small>{t.worker} · {date(t.date)} · {clock(t.start)}</small><p>Abre Escanear QR en Planta.</p><a href={src} download={'turno-'+t.id+'.svg'}>Descargar QR</a> · <button onClick={()=>window.print()}>Imprimir</button></div></div>
 </section>
}
function Reason({label,run}){
 return <details><summary>{label}</summary><form onSubmit={e=>{e.preventDefault();run(fields(e).note)}}><label>Motivo<input required maxLength={120} name="note"/></label><button className="danger85">Confirmar</button></form></details>
}
function Costs({stats,send}){
 const {planned,labor,machine,actual,base,total,complete}=stats
 return <div className="grid85"><section className="box85"><h2>Tiempos registrados</h2>
 <p>{complete?'Operaciones terminadas':'Avance parcial'} · Los tiempos se suman por estación, incluso en paralelo.</p>
 <div className="values86"><div><small>Programado</small><b>{planned} min</b></div><div><small>Personal real</small><b>{labor} min</b></div><div><small>Máquina real</small><b>{machine} min</b></div><div><small>Diferencia</small><b>{labor-planned} min</b></div></div>
 {admin&&<form onSubmit={e=>{e.preventDefault();send({kind:'cost',...Object.fromEntries(Object.entries(fields(e)).map(([k,v])=>[k,Number(v)]))})}}>
 <h2>Costos reales de la OP</h2><p>Importes en soles sin IGV. Registra importes totales y tarifas promedio. Se recalcula con cada parte de trabajo.</p>
 <div className="fields85">{[['materials','Material consumido · S/'],['labRate','Personal · S/ por hora'],['macRate','Máquina · S/ por hora'],['other','Indirectos y otros · S/']].map(([k,label])=><label key={k}>{label}<input name={k} type="number" step="0.01" min="0" required defaultValue={actual?.[k]}/></label>)}</div>
 <button className="primary85">Guardar costos reales</button></form>}</section>
 {admin&&<aside className="box85"><h2>Comparación del lote</h2><p>{base?'Última estimación de la misma revisión y cantidad · '+when(base.at):'Falta una estimación para esta revisión y cantidad. Las OP manuales no tienen ficha vinculada.'}</p>
  {base?.form&&<><div className="between85">Personal previsto <b>{Math.round(+base.form.hours*60)} min</b></div><div className="between85">Máquina prevista <b>{Math.round(+base.form.machineHours*60)} min</b></div></>}
 <div className="between85">Estimado <b>{money(base?.total)}</b></div><div className="between85">Real registrado <b>{money(total)}</b></div>
 <div className="between85">Real − estimado <b className={total>base?.total?'red89':''}>{money(base&&total!=null?total-base.total:null)}</b></div>
 {actual&&<small>Último registro · {actual.by} · {when(actual.at)}</small>}</aside>}</div>
}
