import {useState,useRef} from 'react'
import {useLocation,Link} from 'react-router-dom'
import {cut} from './lotes'
import {held,actor,audit} from './plan'
import {api} from './api'
import {move} from './inventory'
const types={tubo:'Tubos',perfil:'Perfiles',melamina:'Melamina'}
const fmt=n=>n.toLocaleString('es-PE',{maximumFractionDigits:3})
const size=p=>fmt(p.l)+(p.w?' × '+fmt(p.w):'')+' mm'
export function Pieces({d,save,edit}){
 const init=useLocation().pathname.split('/')[3]
 const list=d.mats.filter(x=>x.tipo==='melamina'||(['tubo','perfil'].includes(x.tipo)&&x.unidadCompra==='m'))
 const [id,pick]=useState(list.find(m=>m.id===init)?.id||list.find(m=>m.standard)?.id||list[0].id)
 const m=list.find(x=>x.id===id)
 return <><div className="spread"><h1>Piezas y retazos</h1><Link to="/almacen" className="sub">Ver inventario</Link></div>
 <p className="desc">Disponibilidad física por medida · Todas las dimensiones de corte se expresan en mm.</p>
 <section className="workbench"><aside><div className="box">{Object.keys(types).map(t=><section className="families" key={t}><h3>{types[t]}</h3>{list.filter(x=>x.tipo===t).map(x=><button key={x.id} aria-pressed={id===x.id} onClick={()=>pick(x.id)}>{x.nombre}<small>{d.pendingLengths.some(p=>p.mid===x.id)?'Revisar medidas · ':''}{x.stock.length?fmt(x.stock.reduce((n,s)=>n+s.cantidad,0))+' '+x.unidadCompra:'Sin conteo'}</small></button>)}</section>)}</div></aside>
 <div className="benchbody"><select className="pick mobilemat" aria-label="Material por medida" value={id} onChange={e=>pick(e.target.value)}>{Object.keys(types).map(t=><optgroup key={t} label={types[t]}>{list.filter(x=>x.tipo===t).map(x=><option key={x.id} value={x.id}>{x.nombre}</option>)}</optgroup>)}</select>
 <Bench key={id} {...{d,m,edit,save}}/></div></section></>
}
function Bench({d,m,edit,save}){
 const board=m.tipo==='melamina',stock=m.stock.reduce((n,s)=>n+s.cantidad,0),pending=d.pendingLengths.filter(p=>p.mid===m.id)
 const query=new URLSearchParams(useLocation().search)
 const [variant,V]=useState(query.get('color')??(m.stock[0]?.color||''))
 const [l,L]=useState(Number(query.get('l'))||(board?600:2000)),[w,W]=useState(board?Number(query.get('w'))||400:0),[k,K]=useState(Number(query.get('k')??3)),[note,N]=useState(query.get('op')||''),[qty,Q]=useState(2),[message,show]=useState(''),[sel,choose]=useState('')
 const pieces=d.pieces.filter(p=>p.mid===m.id&&p.n&&(!board||(p.color||'')===variant)).sort((a,b)=>a.l*(a.w||1)-b.l*(b.w||1))
 const usable=pieces.filter(p=>cut(p,l,w,k)),best=usable.find(p=>p.id===sel)||usable[0],rem=best&&cut(best,l,w,k)
 const n=pieces.reduce((a,p)=>a+p.n,0),meters=pieces.reduce((a,p)=>a+p.n*p.l,0)/1000
 const locked=held(d,m.id,null),left=+(stock-meters-locked).toFixed(3),sheet=m.stock.find(s=>(s.color||'')===variant),dims=m.nombre.match(/(\d+) × (\d+) mm/)
 const num=usable.reduce((a,p)=>a+p.n*(board?1:Math.floor((p.l+k)/(l+k))),0)
 function change(fn,reason){
 let ok=save(z=>{
 const v=z.mats.find(x=>x.id===m.id)
 const put=(l,w,n,source,full=false)=>z.pieces.push({mid:m.id,id:crypto.randomUUID(),l,w,n,source,full,color:variant})
 const delta=fn(z,put,v)
 if(!board)move(z,v,null,+((v.stock[0]?.cantidad||0)+delta/1000).toFixed(3),'Piezas',reason)
 if(board&&reason.startsWith('Corte de '))audit(z,v,'Corte de retazo',reason,{color:variant,op:note.trim()})
 z.cutLog.unshift({mid:m.id,at:new Date().toISOString(),reason,by:actor()})
 },reason)
 if(ok)show(reason);return ok
 }
 function usePiece(){
 const reason='Corte de '+size({l,w})+' · '+(note.trim()||'Taller')+' · '+(rem.length?'Resto '+rem.map(([l,w])=>size({l,w})).join(' y '):'Sin sobrante')
 if(change((z,put)=>{let p=z.pieces.find(x=>x.id===best.id);if(!p?.n)throw Error('La pieza ya no está disponible');p.n--;rem.forEach(([a,b])=>put(a,b,1,'Corte · '+(note.trim()||'Taller')));return (rem[0]?.[0]||0)-best.l},reason)){choose('');N('')}
 }
 return <><div className="box"><small className="eyebrow">{types[m.tipo]} / {board?'Planchas y retazos':'Piezas lineales'}</small><h2>{m.nombre}</h2>
 <p>{m.standard?'Medida oficial · Espesor de 1 mm · Barra de 3 000 mm':board?'El saldo de planchas enteras se administra en Inventario. Aquí se cuentan los sobrantes.':'Desglose de diciembre y movimientos de esta demostración.'}</p>
 {board&&m.stock.length>0&&<select aria-label="Acabado" value={variant} className="pick mt-3" onChange={e=>V(e.target.value)}>{m.stock.map(s=><option key={s.color} value={s.color||''}>{s.color||'Sin acabado'}</option>)}</select>}
 {!board&&locked>0&&<p>{locked} m reservados para órdenes, fuera del cálculo.</p>}<div className="pieceK"><div><b>{board?m.stock.find(s=>(s.color||'')===variant)?.cantidad??'—':fmt(meters)}</b>{board?'Planchas':'Metros medidos'}</div><div><b>{n}</b>{board?'Piezas abiertas':'Piezas disponibles'}</div><div><b>{fmt(pieces.reduce((a,x)=>Math.max(a,x.l),0))}</b>Mayor largo (mm)</div></div>
 {board&&edit&&sheet?.cantidad>0&&<details className="mt-3"><summary>Abrir una plancha para cortar</summary><form className="flow" onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget),l=+data.get('l'),w=+data.get('w')
 change((z,put,v)=>{const row=v.stock.find(s=>(s.color||'')===variant);if(!row?.cantidad)throw Error('Sin planchas disponibles');move(z,v,row.color,row.cantidad-1,'Salida','Plancha abierta para corte');put(l,w,1,'Plancha abierta');return 0},'Plancha abierta · '+size({l,w})+' · '+variant)}}>
 <label>Largo (mm)<input type="number" name="l" defaultValue={dims?.[2]} readOnly={!!dims} min="1" max="10000" required/></label><label>Ancho (mm)<input type="number" name="w" defaultValue={dims?.[1]} readOnly={!!dims} min="1" max="10000" required/></label><button className="action">Descontar 1 plancha y habilitar corte</button></form></details>}
 {edit&&<details open={!n} className="mt-3"><summary>＋ Registrar {board?'retazo de melamina':'piezas por largo'}</summary><form className="flow" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,fd=new FormData(form),a=+fd.get('length'),b=+fd.get('width'),q=+fd.get('qty'),place=String(fd.get('place')).trim()||'Almacén',assign=fd.get('assign')==='on'
 if(assign&&a*q>left*1000+.01)return show('Supera los metros pendientes de asignar.')
 if(change((z,put)=>{put(a,b,q,place,a===m.standard);return assign?0:a*q},(assign?'Asignación':'Alta')+' · '+q+' × '+size({l:a,w:b})+' · '+place))form.reset()}}>
 <label>Largo (mm)<input required name="length" type="number" min="1" max={m.standard||30000} defaultValue={m.standard||''}/></label>{board&&<label>Ancho (mm)<input required name="width" type="number" min="1" max="6000"/></label>}
 <label>Piezas<input required type="number" name="qty" min="1" max="9999" defaultValue="1"/></label><label>Ubicación o referencia<input name="place" maxLength={70} placeholder="Rack A · 02"/></label>
 {!board&&left>0&&<label><input style={{width:'auto',display:'inline'}} type="checkbox" name="assign" defaultChecked/> Asignar del saldo sin desglosar ({left} m)</label>}
 <button className="action">Guardar piezas</button></form></details>}</div>
 {message&&<div role="status" className="notice4">{message}</div>}
 {!!pending.length&&<div className="warn"><b>Medidas pendientes · Fuera del cálculo</b>
 <p>El Excel dice metros. Mide cada grupo antes de añadirlo. Elige la unidad original o escribe el largo real de una pieza.</p>
 {pending.map(p=><Medida105 key={p.id} p={p} edit={edit} change={change}/>)}</div>}
 {!board&&left!==0&&<div className="warn">{left>0?fmt(left)+' m pendientes de desglose. Asigna los largos antes de usarlos.':'El saldo es menor que el detalle. Revisa los movimientos antes de cortar.'}</div>}
 {!!n&&<><div className="box"><h2>Comprobar un corte</h2><p>{board?'Una pieza por retazo, sin rotación. Se respeta el sentido de la veta.':'La capacidad se calcula por largo, incluyendo el ancho de corte entre piezas.'}</p>
 <div className="cutFields">{[['Largo',l,L],...(board?[['Ancho',w,W]]:[]),['Corte de sierra',k,K],['Cantidad',qty,Q]].map(([name,val,fn])=><label key={name}>{name}{name==='Cantidad'?'':' (mm)'}<input className="pick" type="number" min={name==='Corte de sierra'?0:1} value={val??''} onChange={e=>fn(e.target.value===''?null:+e.target.value)}/></label>)}</div>
 <div className={num>=qty&&qty>0?'notice4':'warn'}>{qty>0&&Number.isInteger(qty)?'Capacidad '+num+' · Pedido '+qty+'. '+(num<qty?(qty-num===1?'Falta 1.':'Faltan '+(qty-num)+'.'):'Hay material suficiente.'):'Indica la cantidad.'}</div>
 {pieces.map(p=><button key={p.id} className="bar4" aria-pressed={best===p} onClick={()=>choose(p.id)} disabled={!usable.includes(p)}><span className="spread"><b>{p.n} × {size(p)}</b><small>{best===p?'Seleccionada':usable.includes(p)?'Disponible':'No alcanza'} · {p.source}</small></span>
 <div style={{width:Math.max(4,100*p.l/Math.max(...pieces.map(x=>x.l)))+'%',height:board?46:12}}>{usable.includes(p)&&<i style={{width:100*l/p.l+'%',height:board?100*w/p.w+'%':'100%'}}/>}</div></button>)}
 {best&&<><p><b>Resultado por corte</b> · {rem.length?'Se conservan '+rem.map(([l,w])=>size({l,w})).join(' y '):'Pieza consumida'}</p>
 {edit&&<div className="spread mt-3"><input className="pick grow" aria-label="Orden de producción" placeholder="OP o destino (opcional)" value={note} onChange={e=>N(e.target.value)}/><button className="action" disabled={!board&&left<0||!Number.isInteger(qty)||qty<1} onClick={usePiece}>Registrar 1 corte</button></div>}</>}</div></>}
 <div className="box"><h2>Historial de piezas</h2>{d.cutLog.filter(x=>x.mid===m.id).map((x,i)=><p className="py-2" key={i}>{new Date(x.at).toLocaleString('es-PE')} · {x.by} · {x.reason}</p>)}{!d.cutLog.some(x=>x.mid===m.id)&&<p>Los registros y cortes aparecerán aquí.</p>}</div></>
}

function Medida105({p,edit,change}){
 const [unidad,U]=useState(''),[valor,V]=useState('')
 const mm=unidad==='cm'?p.l/100:unidad==='m'?p.l:unidad==='mm'?Number(valor):0
 const valido=Number.isSafeInteger(mm)&&mm>0&&Number.isSafeInteger(mm*p.n)
 const total=mm*p.n/1000
 return <details style={{marginBlock:10}}>
 <summary style={{cursor:'pointer'}}>{p.cell} · {p.n} × {fmt(p.l/1000)} m</summary>
 {edit&&<form className="flow" style={{display:'grid',gap:8}} onSubmit={e=>{
  e.preventDefault()
  if(!valido||!confirm('¿Añadir '+p.n+' × '+mm+' mm al saldo? Total '+fmt(total)+' m.'))return
  change((z,put)=>{
   const pendiente=z.pendingLengths.find(x=>x.id===p.id)
   if(!pendiente||pendiente.mid!==p.mid||pendiente.l!==p.l||pendiente.n!==p.n)throw Error('La medida cambió. Actualiza la ficha.')
   z.pendingLengths=z.pendingLengths.filter(x=>x.id!==p.id)
   put(mm,0,p.n,'Excel · '+p.cell)
   return mm*p.n
  },p.cell+' · '+p.n+' × '+mm+' mm · '+(unidad==='mm'?'medición física':unidad))
 }}>
  <label>Unidad verificada<select value={unidad} onChange={e=>U(e.target.value)} required>
   <option value="">Seleccionar</option><option value="cm">Centímetros</option><option value="m">Metros</option><option value="mm">Ingresar medida en mm</option>
  </select></label>
  {unidad==='mm'&&<label>Largo por pieza en mm<input type="number" min="1" required value={valor} onChange={e=>V(e.target.value)} inputMode="numeric"/></label>}
  {valido&&<p role="status">{p.n} × {mm} mm · Se añadirán {fmt(total)} m{mm>6000?' · Atención, supera 6 m por pieza.':''}</p>}
  <button disabled={!valido} className="sub">Confirmar medida física</button>
 </form>}
 </details>
}
