import {useState} from 'react'
import {Link} from 'react-router-dom'
import {db} from './api'
import {session,write} from './session81'
import {despacho103} from '../server/despacho103'
import {rentabilidad,ventana} from '../server/rc99.mjs'
import {clock,end} from '../server/plant89.mjs'
import {clave98} from './gestion98'
const soles=n=>n==null?'Pendiente':n.toLocaleString('es-PE',{style:'currency',currency:'PEN'})
const pct=n=>n==null?'—':n.toLocaleString('es-PE',{maximumFractionDigits:2})+' %'
const suma=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+86400000*n).toISOString().slice(0,10)
const date=s=>s.split('-').reverse().join('/')
const link=k=>'/rentabilidad?proyecto='+encodeURIComponent(k)
export function Margen({d,jobs,grupos,clave}){
 const [edit,E]=useState(false),[error,M]=useState('')
 const rows=[...grupos].filter(([k])=>!clave||clave===k).map(([k,t])=>{
  const js=jobs.filter(j=>clave98(j.o)===k),hist=(d.finanzas99||[]).filter(x=>x.clave===k),r=hist.at(-1)
  return {k,t,js,hist,r,...rentabilidad(js,r)}
 })
 function guardar(e){
  e.preventDefault()
  const f=new FormData(e.currentTarget),nuevo=db()
  const v={clave,venta:Number(f.get('venta')),presupuesto:Number(f.get('presupuesto')),otros:Number(f.get('otros')),by:session?.id||'local',at:new Date().toISOString()}
  try{
   ;(nuevo.finanzas99??=[]).push(v)
   write(JSON.stringify(nuevo));E(false);M('')
   window.dispatchEvent(new CustomEvent('saved',{detail:'Presupuesto registrado'}))
  }catch(err){M(err.message)}
 }
 return <><p>Importes en soles sin IGV. El margen de fabricación se calcula sobre la venta acordada cuando todas las órdenes tienen costo, preparación cerrada y turnos terminados.</p>
 {!rows.length&&<section className="panel90"><h2>Sin proyectos en esta selección</h2><Link className="mas98" to="/proyectos">Abrir proyectos →</Link></section>}
 {rows.map(x=><section className="panel90 proyecto99" key={x.k}><div className="spread90"><div><small>{x.js.length} OP · {x.con} con costo registrado</small><h2>{x.t}</h2></div>
 {clave?<button className="go90" onClick={()=>E(!edit)}>{edit?'Cancelar':x.r?'Actualizar presupuesto':'Registrar presupuesto'}</button>:<Link className="light90" to={link(x.k)}>Abrir proyecto →</Link>}</div>
 {edit&&clave&&<form className="alta94" data-draft84="true" onSubmit={guardar}>
 {Object.entries({venta:'Venta acordada',presupuesto:'Costo presupuestado',otros:'Costos adicionales fuera de las OP'}).map(([k,t])=><label key={k}>{t} (S/)<input name={k} inputMode="decimal" type="number" min="0" max="10000000000" step="0.01" required defaultValue={x.r?.[k]??(k==='otros'?0:'')}/></label>)}
 <button className="go90">Guardar presupuesto</button>{error&&<p role="alert">{error}</p>}</form>}
 <div className="numeros99">{[['Venta',soles(x.r?.venta)],['Presupuesto',soles(x.r?.presupuesto)],[x.completo?'Costo real':'Costo parcial',soles(x.costo)],['Utilidad',soles(x.utilidad)],['Margen',pct(x.margen)]].map(([t,v],i)=><div key={t} className={i>=3&&x.utilidad!=null?(x.utilidad<0?'perdida99':'ganancia99'):''}>{t}<b>{v}</b></div>)}</div>
 <p>{!x.r?'Registra la venta y el presupuesto para calcular el margen.':!x.completo?'Pendiente de completar las órdenes y sus costos.':x.desvio===0?'Costo dentro del presupuesto.':soles(Math.abs(x.desvio))+(x.desvio>0?' por encima del presupuesto.':' por debajo del presupuesto.')} {x.r&&'Adicionales incluidos en el costo registrado · '+soles(x.r.otros)}</p>
 {clave&&<>{x.js.map(j=><Link key={j.o.id} className="line90" to={'/planta/'+j.o.id}><b>{j.o.code}</b><span>{j.o.product}</span><strong>{soles(j.cost?.total)}</strong> →</Link>)}
 {x.js.filter(j=>j.o.bom87||j.o.lote104).map(({o})=>{
  const r=despacho103(d,o)
  return <Link key={'salida'+o.id} className="line90" to={'/produccion/'+o.id}><b>{o.code}</b><span>Despacho al cliente</span><strong>{r.despachadas} de {r.cantidad}</strong> →</Link>
 })}
 {!!x.hist.length&&<details><summary>Historial de presupuestos · {x.hist.length}</summary>{x.hist.slice().reverse().map((v,i)=><p key={i}>{new Date(v.at).toLocaleString('es-PE',{timeZone:'America/Lima'})} · {v.by} · Venta {soles(v.venta)} · Presupuesto {soles(v.presupuesto)} · Adicionales {soles(v.otros)}</p>)}</details>}</>}
 </section>)}</>
}
export function Gantt({jobs,ahora}){
 const hoy=ahora.slice(0,10),[inicio,I]=useState(hoy),[n,N]=useState(7),[recurso,R]=useState('')
 const dias=ventana(inicio,n)
 const turnos=jobs.flatMap(j=>j.turns.map(t=>({...t,o:j.o}))).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)
 const filtros=[...new Set(turnos.flatMap(t=>['Persona · '+t.worker,t.machine?'Máquina · '+t.machine:null]).filter(Boolean))]
 const visibles=turnos.filter(t=>!recurso||['Persona · '+t.worker,'Máquina · '+t.machine].includes(recurso))
 const lista=visibles.filter(t=>dias.includes(t.date))
 const desde=n===1?0:Math.min(420,...lista.map(t=>Math.floor(t.start/60)*60)),hasta=n===1?1440:Math.max(1080,...lista.map(t=>Math.ceil((t.start+t.duration)/60)*60))
 const ancho=hasta-desde
 return <section className="panel90 calendario99">
 <div className="mandos99"><button aria-label="Período anterior" onClick={()=>I(suma(inicio,-n))}>←</button><button onClick={()=>I(hoy)}>Hoy</button><button aria-label="Período siguiente" onClick={()=>I(suma(inicio,n))}>→</button>
 <input aria-label="Fecha inicial" type="date" min="2000-01-01" max="2099-12-31" value={inicio} onChange={e=>{if(e.target.value&&e.target.validity.valid)I(e.target.value)}}/>
 <select aria-label="Escala del Gantt" value={n} onChange={e=>N(+e.target.value)}><option value={1}>Día</option><option value={7}>7 días</option><option value={14}>14 días</option></select>
 <select aria-label="Recurso" value={recurso} onChange={e=>R(e.target.value)}><option value="">Todo el equipo</option>{filtros.map(t=><option key={t}>{t}</option>)}</select></div>
 <p>{date(inicio)}{n>1?' – '+date(dias.at(-1)):''} · {lista.length} turnos · Lima · {clock(desde)} a {clock(hasta)}</p>
 <div className="leyenda99">{['Programada','En curso','Terminada','Bloqueada','Vencida'].map(t=><span key={t} data-estado={t}>{t}</span>)}</div>
 {!lista.length?<div className="vacio99"><h2>Sin turnos en este período</h2>{visibles.length>0&&<button className="light90" onClick={()=>I((visibles.find(t=>t.date>=hoy)||visibles.at(-1)).date)}>Ir a un turno programado</button>} <Link className="mas98" to="/planta">Abrir Planta →</Link></div>:
 <div className="scroll99" role="region" aria-label="Cronograma de producción" tabIndex={0}><div className="gantt99" style={{minWidth:216+(n===1?720:90*n)+'px'}}>
 <div className="row99"><b>Operación y recurso</b><div className="fechas99">{(n===1?Array.from({length:12},(_,i)=>clock(i*120)):dias).map(v=><span key={v} className={v===hoy?'hoy99':''}>{n===1?v:new Date(v+'T12:00Z').toLocaleDateString('es-PE',{day:'numeric',weekday:'short',timeZone:'America/Lima'})}</span>)}</div></div>
 {lista.map(t=>{
 const estado=t.state!=='Terminada'&&t.state!=='Bloqueada'&&end(t)<ahora?'Vencida':t.state
 const texto=t.o.code+' · '+t.station+' · '+date(t.date)+' '+clock(t.start)+'–'+clock(t.start+t.duration)+' · '+estado
 return <Link key={t.id} className="row99" aria-label={texto} title={texto} to={'/planta/'+t.op+'?tarea='+t.id}>
 <div><b>{t.o.code} · {t.station}</b><small>{[t.worker,t.machine].filter(Boolean).join(' · ')}</small><small>{date(t.date).slice(0,5)} · {clock(t.start)}–{clock(t.start+t.duration)} · {estado}</small></div>
 <div className="pista99" style={{backgroundSize:(100/(n===1?12:n))+'% 100%'}}><span data-estado={estado} style={{left:(dias.indexOf(t.date)+(t.start-desde)/ancho)*100/n+'%',width:t.duration*100/ancho/n+'%'}}/></div></Link>
 })}</div></div>}
 {jobs.filter(j=>!j.turns.length).map(j=><Link className="line90" key={j.o.id} to={'/planta/'+j.o.id}><span>{j.o.code} · {j.o.product}</span>Sin programar →</Link>)}
 </section>
}
