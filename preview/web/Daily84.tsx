import {useState} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {flow,countRows,checkCounts,reconcileCount,ledger,filterRows,exportCSV,localTime} from './ledger84'
import {dispatch,round,linear} from './plan'
import {move,day} from './inventory'
import {Labels} from './Labels84'
const num=n=>n==null?'—':n.toLocaleString('es-PE',{maximumFractionDigits:4})
const unit=(u,n)=>n===1?u:({unidad:'unidades',pieza:'piezas',plancha:'planchas',caja:'cajas',par:'pares',rollo:'rollos',bolsa:'bolsas',juego:'juegos'}[u]||u)
const unique=a=>[...new Set(a.filter(Boolean))].sort()
const title=m=>m.nombre+(m.ubicacion?' · '+m.ubicacion:'')
export function Daily({d,save,edit}){
 const [, , ,tab='kardex',id]=useLocation().pathname.split('/')
 const routes=[['kardex','Kardex'],['reservas','Reservas'],['conteo','Conteo físico'],['ubicaciones','Ubicaciones'],['etiquetas','Etiquetas']]
 const props={d,save,edit,id}
 return <section className="daily84">
 <div className="top84"><h1>Operación de almacén</h1><Link className="sub" to="/almacen/escanear">Escanear código</Link></div>
 <nav>{routes.map(([k,label])=><Link key={k} aria-current={tab===k?'page':undefined} to={'/almacen/movimientos/'+k}>{label}</Link>)}</nav>
 {tab==='reservas'?<Reservations {...props}/>:tab==='conteo'?<Count {...props}/>:tab==='ubicaciones'?<Locations {...props}/>:tab==='etiquetas'?<Labels d={d}/>:<Journal {...props}/>}
 </section>
}
function Journal({d,id,edit}){
 const [f,set]=useState({mid:id||'',q:'',start:'',end:'',kind:'',project:'',color:''}),[limit,more]=useState(40)
 const bind=k=>({value:f[k],onChange:e=>{set({...f,[k]:e.target.value});more(40)}})
 const all=ledger(d),rows=filterRows(all,f),m=d.mats.find(x=>x.id===f.mid)
 const today=day(Date.now()),active=rows.filter(x=>day(x.at)===today)
 const variant=new Set(rows.map(x=>JSON.stringify([x.mid,x.color||'']))).size===1&&!!m
 const amount=kind=>{
  const movements=rows.filter(x=>flow(x)===kind)
  if(!variant)return movements.length
  const value=round(movements.reduce((s,x)=>s+Math.abs(x.delta??x.after),0))
  return num(value)+' '+unit(m.unidadCompra,value)
 }
 const [advanced,toggle]=useState(false)
 function download(){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([exportCSV(rows)],{type:'text/csv;charset=utf-8'}))
 a.download='Kardex-'+today+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 return <>
 <div className="stats84">{[['Registros',rows.length],['Hoy en Lima',active.length],['Entradas',amount('Entrada')],['Salidas',amount('Salida')]].map(([k,n])=><div key={k}><small>{k}</small><strong>{n}</strong></div>)}</div>
 <div className="panel84 filter84"><div className="fields84" data-open={advanced}>
 <label>Material<select value={f.mid} onChange={e=>{set({...f,mid:e.target.value,color:''});more(40)}}><option value="">Todos los materiales</option>{d.mats.map(x=><option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
 <label>Buscar<input type="search" placeholder="OP, color, responsable…" {...bind('q')}/></label>
 <button className="sub advanced84" aria-expanded={advanced} onClick={()=>toggle(!advanced)}>{advanced?"Ocultar filtros":"Más filtros"} · {[f.project,f.kind,f.color,f.start,f.end].filter(Boolean).length}</button>
 <label>Movimiento<select {...bind('kind')}><option value="">Todos</option>{unique(all.map(x=>x.kind)).map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Proyecto<select {...bind('project')}><option value="">Todos</option>{unique(all.map(x=>x.project)).map(k=><option key={k}>{k}</option>)}</select></label>
 {m&&all.some(x=>x.mid===m.id&&x.color)&&<label>Color<select {...bind('color')}><option value="">Todos</option>{unique(all.filter(x=>x.mid===m.id).map(x=>x.color)).map(k=><option key={k}>{k}</option>)}</select></label>}
 <label>Desde<input type="date" {...bind('start')}/></label><label>Hasta<input type="date" {...bind('end')}/></label>
 </div>
 <div className="top84"><button className="sub" onClick={()=>set({mid:'',q:'',kind:'',project:'',color:'',start:'',end:''})}>Limpiar filtros</button>
 <button className="sub" disabled={!rows.length} onClick={download}>Exportar CSV ↓</button>
 <Link className="action" to={m?'/almacen/'+m.id:'/almacen'}>{edit?m?'Mover este material':'Elegir material para mover':'Ver inventario'} →</Link></div></div>
 <p>{f.start&&f.end&&f.start>f.end?'La fecha inicial supera la final.':variant?'Cantidades físicas de la variante filtrada.':'Entradas y salidas cuentan movimientos. Selecciona un material y filtra por color para ver cantidades.'} Los ajustes de conteo se muestran aparte. Horario de Lima.</p>
 <div className="panel84 journal84">
 {rows.slice(0,limit).map(r=><details key={r.id}><summary>
 <span><b>{r.kind}</b><small>{localTime(r.at)}</small></span>
 <span><b>{r.name} {r.color}</b><small>{[r.project,r.op,r.note!==r.op?r.note:null].filter(Boolean).join(' · ')||'Sin referencia'}</small></span>
 <span className={r.delta>0?'plus84':r.delta<0?'minus84':''}>{r.delta?((r.delta>0?'+':'')+num(r.delta)):r.amount?num(r.amount):flow(r)==='Entrada'?'+'+num(r.after):flow(r)==='Inicial'?'Inicial':'—'} {r.delta||r.amount?unit(r.unit,Math.abs(r.delta||r.amount)):''}{flow(r)==='Ajuste'&&<small>Ajuste</small>}</span>
 <span>{num(r.before)} → <b>{num(r.after)}</b><small>Saldo físico</small></span>
 </summary><div className="info84">
 <p>Registró {r.by||'sin dato'} · {r.loc||'Sin ubicación registrada'} {r.cut&&' · Corte '+r.cut}{r.locked!=null&&' · Reservado '+num(r.locked)}</p>
 <small>Registro {r.id}{r.batch&&' · Lote '+r.batch}{r.rid&&' · Reserva '+r.rid}</small>
 <Link to={'/almacen/'+r.mid}>Abrir ficha →</Link>{r.orderId&&<Link to={'/pedidos/'+r.orderId}>Pedido →</Link>}
 </div></details>)}
 {!rows.length&&<p>Sin movimientos para esta selección.</p>}
 {limit<rows.length&&<button className="sub" onClick={()=>more(limit+40)}>Mostrar más</button>}</div></>
}
export function Reservations({d,save,edit,mid}){
 const [q,search]=useState(''),[scope,filter]=useState(mid?'Todas':'Activas')
 const list=(d.reservas||[]).filter(r=>!mid||r.mid===mid)
 const items=list.filter(r=>(scope==='Todas'||(scope==='Activas'?!r.closed:scope==='Cerradas'?r.closed:r.delivered>(r.returned||0)))&&norm([r.op,r.project,r.color,d.mats.find(m=>m.id===r.mid)?.nombre].join(' ')).includes(norm(q)))
 return <div className="reservations84">
 {!mid&&<div className="top84"><input type="search" placeholder="Buscar proyecto, OP o material" aria-label="Buscar reserva" onChange={e=>search(e.target.value)}/><select aria-label="Estado de reserva" value={scope} onChange={e=>filter(e.target.value)}>{['Activas','Con entregas','Cerradas','Todas'].map(k=><option key={k}>{k}</option>)}</select>{edit&&<Link className="action" to="/almacen">Reservar desde inventario →</Link>}</div>}
 {!items.length&&<p>Sin reservas para esta selección. En la ficha del material, elige Reservar.</p>}
 {items.map(r=>{
 const m=d.mats.find(x=>x.id===r.mid),back=round((r.delivered||0)-(r.returned||0))
 return <article className="panel84" key={r.id}>
 <div className="top84"><b>{r.project&&r.project+' · '}{r.op}</b><strong>{r.closed||'Activa'}</strong></div>
 {r.productionId&&<Link to={'/produccion/'+r.productionId}>Ver orden de producción →</Link>}
 <Link to={'/almacen/'+m.id}>{m.nombre} {r.color}</Link>
 <small>{localTime(r.at)} · {r.by||'Registro anterior'} · {m.ubicacion||'Sin ubicación'}</small>
 <p>Reserva de {num(r.initial??r.qty)} {unit(m.unidadCompra,r.initial??r.qty)} · Pendiente {r.closed?0:num(r.qty)} {r.initial!=null&&' · Entregado '+num(r.delivered)+' · Devuelto '+num(r.returned)}</p>
 {edit&&[...(!r.closed?['Entregar','Liberar']:[]),...(back>0?['Devolver']:[])].map(kind=>{
 const max=kind==='Devolver'?back:r.qty
 return <details key={kind+'-'+max}><summary>{kind}{kind==='Devolver'&&r.pid?' pieza completa':''}</summary>
 <form className="fields84" onSubmit={e=>{
 e.preventDefault();const data=new FormData(e.currentTarget),n=Number(data.get('n')),who=String(data.get('who'))
 if(!confirm('¿'+kind+' '+n+' '+unit(m.unidadCompra,n)+' · '+m.nombre+' · '+r.op+'?'))return
 save(z=>dispatch(z,r.id,kind,n,who,move),'Operación registrada')
 }}>
 <label>Cantidad ({m.unidadCompra})<input type="number" name="n" required readOnly={!!r.pid} defaultValue={max} max={max} step="any" min="0.0001"/></label>
 <label>{kind==='Liberar'?'Motivo':kind==='Entregar'?'Recibe':'Devuelve'}<input required name="who" maxLength={100}/></label>
 <button className="action">Confirmar {kind.toLowerCase()}</button></form></details>
 })}
 </article>
 })}
 </div>
}
function Count({d,save,edit}){
 const [draft,set]=useState({}),[loc,place]=useState(''),[q,query]=useState(''),[review,show]=useState(false),[err,warn]=useState('')
 const all=countRows(d),rows=Object.values(draft),filtered=all.filter(r=>(!loc||loc===(r.loc||'-'))&&norm(r.name+' '+(r.color||'')).includes(norm(q)))
 const text=r=>r.name+' '+(r.color||'')+' · '+r.unit
 if(!edit)return <p>Se requiere permiso de Almacén para conciliar un conteo.</p>
 return <div data-draft84={!!rows.length}>
 <div className="top84"><h2>{review?'Conciliar diferencias':'Conteo por ubicación'}</h2><Link to="/almacen/retazos">Tubos y perfiles por pieza →</Link></div>
 <p>Cuenta las unidades físicas, incluidas las reservadas. Deja en blanco lo que no contaste. Los valores se conservan al filtrar mientras permanezcas aquí.</p>
 {!review?<><div className="fields84"><label>Ubicación<select value={loc} onChange={e=>place(e.target.value)}><option value="">Todas</option><option value="-">Sin ubicación</option>{unique(all.map(r=>r.loc)).map(l=><option key={l}>{l}</option>)}</select></label><label>Material o color<input type="search" value={q} onChange={e=>query(e.target.value)}/></label></div>
 <div className="top84 sticky84"><span>{rows.length} conteos · {filtered.length} filas visibles</span>
 <button className="action" disabled={!rows.length} onClick={()=>{try{checkCounts(d,rows);warn('');show(true);window.scrollTo(0,0)}catch(e){warn(e.message)}}}>Revisar diferencias</button>{err&&<p role="alert">{err}</p>}</div>
 {filtered.map(r=><label className="count84" key={r.id}><span>{text(r)}<small>{r.loc||'Sin ubicación'}</small></span>
 <input type="number" step="any" min="0" inputMode="decimal" placeholder="—" value={draft[r.id]?.raw??''} onChange={e=>{
 const raw=e.target.value,next={...draft}
 if(raw==='')delete next[r.id];else next[r.id]={...r,raw,value:Number(raw)}
 set(next);warn('')
 }}/></label>)}</>:<div className="panel84">
 <h2>{rows.filter(r=>r.n!==r.value).length} diferencias de {rows.length} conteos</h2>
 {rows.map(r=><div className="top84" key={r.id}><b>{text(r)}</b><span>{num(r.n)} → {num(r.value)} · {r.n===null?'Inicial':'Diferencia '+num(round(r.value-r.n))}</span></div>)}
 <form className="fields84" onSubmit={e=>{
 e.preventDefault();const note=String(new FormData(e.currentTarget).get('note'))
 if(confirm('¿Registrar el conteo en el Kardex? Filas revisadas · '+rows.length)&&save(z=>reconcileCount(z,rows,note),'Conteo registrado')){set({});show(false);warn('Conteo registrado. Consulta el Kardex.')}
 }}><label>Acta o motivo<input required name="note" maxLength={120}/></label><button className="sub" type="button" onClick={()=>show(false)}>Corregir</button><button className="action">Aplicar conteo</button></form>
 </div>}
 </div>
}
function Locations({d,save,edit}){
 const [q,query]=useState(''),[loc,place]=useState('')
 const list=d.mats.filter(m=>(!loc||loc===(m.ubicacion||'-'))&&norm(title(m)).includes(norm(q)))
 return <><div className="fields84"><label>Ubicación<select onChange={e=>place(e.target.value)}><option value="">Todas</option><option value="-">Sin ubicación</option>{unique(d.mats.map(m=>m.ubicacion)).map(k=><option key={k}>{k}</option>)}</select></label><label>Buscar material o ubicación<input type="search" onChange={e=>query(e.target.value)}/></label></div>
 <p>{list.length} fichas · Cada traslado mueve toda la ficha, con sus variantes y reservas. El saldo se conserva.</p>
 {list.map(m=><details key={m.id} className="panel84"><summary>{title(m)} {!m.ubicacion&&' · Sin ubicación'}</summary>
 <Link to={'/almacen/'+m.id}>Ficha →</Link>
 {edit&&<form className="fields84" onSubmit={e=>{
 e.preventDefault();const f=new FormData(e.currentTarget),dest=['zona','rack','nivel'].map(k=>String(f.get(k)).trim())
 if(dest.some(s=>!s))return
 const to=dest[0]+' · Rack '+dest[1]+' · Nivel '+dest[2]
 if(confirm('¿Trasladar '+m.nombre+' a '+to+'?'))save(z=>{
 const v=z.mats.find(x=>x.id===m.id)
 if(v.ubicacion!==m.ubicacion)throw Error('La ubicación cambió.')
 relocate(z,v,to)
 },'Traslado registrado')
 }}><label>Zona<input name="zona" required maxLength={40}/></label><label>Rack<input name="rack" required maxLength={20}/></label><label>Nivel<input name="nivel" required maxLength={20}/></label><button className="action">Trasladar ficha</button></form>}</details>)}</>
}
import {relocate} from './ledger84'
