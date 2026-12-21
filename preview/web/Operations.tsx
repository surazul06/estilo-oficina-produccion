import {logChange} from './quality83'
import {team,session,storage,write} from './session81'
import {useState,useRef,useEffect} from 'react'
import {Link,useNavigate,useLocation} from 'react-router-dom'
import {plan,held,round,reserve,minSet,checkout,toolState} from './plan'
import {api,db} from './api'
import {rol} from './sesion'
import {puede} from '../../src/domain/permisos'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {day} from './inventory'
const baseTools=[]
import qr from 'qrcode-generator'

const edit=puede(rol,'stock.editar'),buy=puede(rol,'pedido.crear')
const date=t=>new Date(t).toLocaleString('es-PE',{dateStyle:'short',timeStyle:'short',timeZone:'America/Lima'})
const code=m=>m.name?m.id:'EO-'+m.id
function store(fn,msg){
 if(!edit)return false
 try{const z=db();fn(z);write(JSON.stringify(z));window.dispatchEvent(new CustomEvent('saved',{detail:msg}));return true}catch(e){alert(e.message);return false}
}
const mat=(z,m)=>z.mats.find(x=>x.id===m.id)
import {Reservations} from './Daily84'
function Lines({d,mid=undefined}){return <Reservations d={d} mid={mid} edit={edit} save={store}/>}
export function Control({d,m}){
 const [i,choose]=useState(0),[tab,set]=useState(''),[op,order]=useState(''),[message,say]=useState('')
 const c=m.stock[i]?.color||null,p=plan(d,m,c),linear=['tubo','perfil'].includes(m.tipo)&&m.unidadCompra==='m'
 const pieces=d.pieces.filter(x=>x.mid===m.id&&x.n>0&&norm(x.color||"")===norm(c||""))
 return <div className="v6panel">
 {m.stock.length>1&&<select className="pick" value={i} onChange={e=>choose(+e.target.value)}>{m.stock.map((x,j)=><option key={j} value={j}>{x.color||'Sin color'}</option>)}</select>}
 {m.stock.length>1?<div className="v6fig">{[['Libre',p.available],['Reservado',p.res],['En pedido',p.inbox]].map(([t,n])=><div key={t}><small>{t}</small><b>{n??'—'}</b></div>)}</div>:null}
 <div className="v6actions">{[...(edit?['Reservar','Mínimos']:[]),'Código'].map(x=><button type="button" aria-pressed={tab===x} key={x} onClick={()=>{set(tab===x?'':x);say('')}}>{x}</button>)}</div>
 {message&&<p role="status">{message}</p>}
 {tab==='Mínimos'&&<form className="vform" onSubmit={e=>{e.preventDefault();let f=new FormData(e.currentTarget);if(store(z=>minSet(mat(z,m),+f.get('min'),+f.get('goal')),'Umbrales guardados')){set('');say('Mínimo y objetivo guardados.')}}}>
 <label>Mínimo por variante<input type="number" step="any" required name="min" min="0" defaultValue={p.min}/></label><label>Reponer hasta<input type="number" step="any" required name="goal" min="0" defaultValue={p.goal}/></label><button className="vmain">Guardar mínimos</button></form>}
 {tab==='Reservar'&&<>{p.available>0?<form className="vform" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),pid=f.get('piece'),n=pid?pieces.find(x=>x.id===pid).l/1000:+f.get('qty')
 if(store(z=>reserve(z,mat(z,m),c,op,n,pid,String(f.get("project"))),'Reserva creada')){say('Reserva creada · '+n+' '+m.unidadCompra);set('')}}}>
 <label>Proyecto<input name="project" maxLength={80} list="projects84" placeholder="Nombre o código (opcional)"/></label><datalist id="projects84">{[...new Set((d.reservas||[]).map(x=>x.project).filter(Boolean))].map(n=><option key={n} value={n}/>)}</datalist>
 <label>Orden de producción<input maxLength={60} list="ops" placeholder="Escribe o elige una OP" required value={op} onChange={e=>order(e.target.value)}/></label><datalist id="ops">{[...new Set((d.reservas||[]).map(x=>x.op))].map(x=><option key={x} value={x}/>)}</datalist>
 {linear?<label>Pieza completa<select name="piece" required>{pieces.map(x=><option key={x.id} value={x.id}>{x.l} mm · {x.n} disponibles</option>)}</select></label>:<label>Cantidad ({m.unidadCompra})<input type="number" step="any" min=".001" name="qty" required max={p.available}/></label>}
 <button className="vmain" disabled={linear&&!pieces.length}>Confirmar reserva</button></form>:<p>Sin saldo libre. Registra un ingreso o revisa Compras.</p>}<Lines d={d} mid={m.id}/></>}
 {tab==='Código'&&<Label m={m} d={d}/>}
 <p>{m.minimo==null?'Sugerido':'Configurado'} · Mín. {p.min} / Objetivo {p.goal}{p.need>0&&<> · <Link to="/almacen/reposicion">Reponer {p.need} →</Link></>}</p></div>
}
export function Restock({d}){
 const [tab,set]=useState('Necesidades'),[selected,select]=useState([]),[busy,wait]=useState(false),[err,say]=useState(''),nav=useNavigate()
 const all=d.mats.flatMap(m=>m.stock.map((s,i)=>({m,c:s.color,id:m.id+':'+i,...plan(d,m,s.color)}))).filter(x=>x.available<=x.min)
 const rows=all.filter(x=>x.need>0&&!d.pendingLengths.some(p=>p.mid===x.m.id)),picked=rows.filter(x=>selected.includes(x.id))
 async function send(){
 wait(true)
 try{
 const z=db()
 for(const r of picked)if(plan(z,mat(z,r.m),r.c).need!==r.need)throw Error('Cambió el saldo. Actualiza y revisa las cantidades.')
 const p=await api('/api/pedidos',{method:'POST',body:JSON.stringify({restock:true,nota:'Reposición de Almacén · mínimo y objetivo',proyectoId:null,lineas:picked.map(x=>({materialId:x.m.id,color:x.c,cantidad:x.need}))})});nav('/pedidos/'+p.id)
 }catch(e){say(e.message);wait(false)}
 }
 return <section className="v6"><div className="spread"><h1>Reposición y reservas</h1><Link className="sub" to="/almacen">Inventario →</Link></div>
 <p className="desc">El saldo libre descuenta reservas. Al llegar al mínimo, se propone completar el objetivo descontando pedidos pendientes.</p>
 <div className="v6actions">{['Necesidades','En pedido','Reservas'].map(t=><button key={t} aria-pressed={t===tab} onClick={()=>set(t)}>{t} · {t==='Necesidades'?rows.length:t==='En pedido'?d.orders.filter(o=>!o.cancelado&&o.lineas.some(l=>l.recibido<l.cantidad)).length:(d.reservas||[]).filter(r=>!r.closed).length}</button>)}</div>
 <section className="box">{tab==='Reservas'?<Lines d={d}/>:tab==='En pedido'?<>{d.orders.filter(o=>!o.cancelado&&o.lineas.some(l=>l.recibido<l.cantidad)).map(o=><Link key={o.id} className="v6line" to={'/pedidos/'+o.id}><b>{o.nota||o.proyecto||'Pedido'} · {o.lineas.length} líneas</b><span>Ver pedido →</span></Link>)}<Link to="/pedidos">Ir a Compras →</Link></>:<>
 <p>Los mínimos sugeridos son orientativos. Puedes ajustarlos en cada ficha. Se excluyen saldos sin contar y largos sin confirmar.</p>
 {buy&&<div className="spread v6sticky"><button className="sub" onClick={()=>select(picked.length===rows.length?[]:rows.map(x=>x.id))}>{picked.length===rows.length?'Quitar selección':'Seleccionar todos'}</button><button className="action" disabled={!picked.length||busy} onClick={send}>Crear pedido ({picked.length})</button></div>}{err&&<p role="alert">{err}</p>}
 {rows.map(r=><div key={r.id} className="v6line"><div className="v6item">{buy&&<input type="checkbox" aria-label={'Incluir '+r.m.nombre} checked={selected.includes(r.id)} onChange={e=>select(e.target.checked?[...selected,r.id]:selected.filter(x=>x!==r.id))}/>}<div><Link to={'/almacen/'+r.m.id}>{r.m.nombre} {r.c}</Link><small>Libre {r.available} · Mín. {r.min} · Objetivo {r.goal} · En pedido {r.inbox}</small></div></div><b>+ {r.need} {r.m.unidadCompra}</b></div>)}
 {!rows.length&&<p>No hay necesidades sin cubrir.</p>}</>}</section></section>
}
export function Gear({d}){
 const tools=d.tools??baseTools
 const overdue=x=>!x.end&&x.due&&x.due<day(Date.now())
 const [q,search]=useState(''),[dept,filter]=useState(''),[id,pick]=useState(useLocation().pathname.split('/')[3]||''),[state,set]=useState(useLocation().search==='?revisar'?'Revisar':'')
 const list=tools.map(t=>({...t,...toolState(d,t)})),shown=list.filter(t=>(!dept||t.dept===dept)&&norm(t.name+' '+t.id+' '+t.active.map(x=>x.who).join(' ')).includes(norm(q))&&(!state||(state==='Revisar'?t.count===null:state==='Vencidas'?t.active.some(overdue):t.active.some(a=>a.kind===state))))
 return <section className="v6"><h1>Herramientas</h1><p className="desc">Hoja HERRAMIENTAS · {list.length} fichas · {list.filter(t=>t.count===null).length} por verificar. Confirma la disponibilidad física antes de asignar. Los responsables se registran aquí.</p>
 <div className="v6actions">{['','Préstamo','Mantenimiento','Vencidas','Revisar'].map(k=><button key={k} aria-pressed={k===state} onClick={()=>set(k)}>{k||'Todas'} {k&&list.filter(t=>k==='Revisar'?t.count===null:k==='Vencidas'?t.active.some(overdue):t.active.some(x=>x.kind===k)).length||''}</button>)}</div>
 <div className="box"><div className="spread"><input className="pick grow" type="search" placeholder="Buscar equipo, código o responsable" value={q} onChange={e=>search(e.target.value)}/><select className="pick" aria-label="Zona" onChange={e=>filter(e.target.value)}><option value="">Todas las zonas</option>{[...new Set(list.map(t=>t.dept))].map(t=><option key={t}>{t}</option>)}</select></div>
 {shown.sort((a,b)=>Number(b.id===id)-Number(a.id===id)).map(t=><div key={t.id}><button className="v6line" onClick={()=>pick(t.id===id?'':t.id)} aria-expanded={id===t.id}><div><b>{t.name}</b><small>{t.dept} · {t.id}</small></div><span>{t.count===null?'Verificar conteo':t.free+' de '+t.count+' libres'} {t.id===id?'−':'+'}</span></button>
 {id===t.id&&<section className="v6gear"><p>Excel · {t.source} = {tools.find(x=>x.id===t.id).count}{t.review&&t.dept==='Planta 2'?' · H'+t.source.slice(1)+' = '+(t.alt??'sin dato'):''} · {t.remark||''}</p>
 {edit&&(t.count===null?<form className="flow" onSubmit={e=>{e.preventDefault();let n=+new FormData(e.currentTarget).get('n');store(z=>{(z.confirmed??={})[t.id]=n;z.lastConfirm=new Date().toISOString();logChange(z,{id:t.id,nombre:t.name},'Conteo confirmado · '+n+' · '+t.dept,session?.id||rol)},'Conteo confirmado')}}><label>Cantidad física verificada<input type="number" name="n" min="0" required/></label><button className="action">Confirmar conteo</button></form>:<form className="flow" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(store(z=>checkout(z,t,f.get('who'),+f.get('n'),f.get('kind'),f.get('note'),f.get('due')),'Herramientas asignadas'))e.currentTarget.reset()}}>
 <label>Operación<select name="kind"><option>Préstamo</option><option>Mantenimiento</option></select></label><label>Responsable<input name="who" required maxLength={70}/></label><label>Unidades<input type="number" name="n" min="1" max={t.free} defaultValue="1" required/></label><label>Devolución prevista<input type="date" min={day(Date.now())} name="due"/></label><label>OP o nota<input name="note"/></label><button className="action" disabled={!t.free}>Registrar asignación</button></form>)}
 {t.log.map(x=><div className="v6line" key={x.id}><div><b>{x.kind} · {x.who} × {x.qty}</b><small>{date(x.at)} · {x.by} · {x.note} {x.due&&<b className={overdue(x)?'minus84':''}>{overdue(x)?'Vencida':'Prevista'} · {x.due}</b>} {x.end?' · Devuelto '+date(x.end)+' · '+(x.returnedBy||''):''}</small></div>{edit&&!x.end&&<button className="sub" onClick={()=>store(z=>{const log=z.gearLog.find(y=>y.id===x.id);if(log.end)throw Error('Ya se registró la devolución.');log.end=new Date().toISOString();log.returnedBy=session?.id||rol},'Devuelto al inventario')}>Registrar devolución</button>}</div>)}
 <details><summary>Etiqueta QR y código de barras</summary><Label m={t} d={d}/></details></section>}</div>)}
 {!shown.length&&<p>Sin coincidencias.</p>}</div></section>
}
const ids=d=>[...d.mats,...(d.tools??baseTools)]
function Label({m,d}){
 const tag=code(m),a=qr(0,'M');a.addData(tag);a.make()
 const picture='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(a.createSvgTag(6,24))
 return <div className="v6qr"><a href={picture} download={tag+'.svg'}><img alt={'QR '+tag} src={picture}/>{tag} · Descargar QR</a>
 {edit&&<form className="vform" onSubmit={e=>{e.preventDefault();const v=String(new FormData(e.currentTarget).get('bar')).trim();store(z=>{if(v&&ids(z).some(x=>x.id!==m.id&&[code(x),z.bars?.[x.id]].some(k=>k&&norm(k)===norm(v))))throw Error('Este código pertenece a otra ficha.');(z.bars??={})[m.id]=v},'Código actualizado')}}><label>Código del proveedor<input name="bar" maxLength={120} defaultValue={d.bars?.[m.id]||''} placeholder="EAN o código de barras"/></label><button className="sub">Guardar código</button></form>}</div>
}
export function Scan({d}){
 const nav=useNavigate(),video=useRef(null),reader=useRef(null),running=useRef(false),[q,set]=useState(''),[msg,say]=useState(''),[on,show]=useState(false)
 function stop(){running.current=false;reader.current?.stop();video.current?.srcObject?.getTracks().forEach(t=>t.stop());show(false)}
 useEffect(()=>()=>stop(),[])
 function find(s){stop();set(s)
 const event=d.plant89?.find(x=>x.kind==='plan'&&'EO-OP-'+x.id===s.trim())
 if(event){nav('/planta/'+event.op+'?tarea='+event.id);return}
 let m=ids(d).find(x=>[code(x),d.bars?.[x.id]].some(k=>k&&norm(k)===norm(s)))
 if(m)nav('/almacen/'+(m.name?'herramientas/':'')+m.id);else say('Código sin vincular. Guarda este valor en Código dentro de la ficha.')}
 async function start(file?){
 stop();say('');let url
 try{
 const r=new (await import('@zxing/browser')).BrowserMultiFormatReader()
 if(file){url=URL.createObjectURL(file);find((await r.decodeFromImageUrl(url)).getText());return}
 running.current=true;show(true)
 const active=await r.decodeFromConstraints({video:{facingMode:{ideal:'environment'}}},video.current,(result)=>{if(result&&running.current)find(result.getText())})
 reader.current=active;if(!running.current)active.stop()
 }catch{stop();say(file?'No se identifica el código. Prueba una imagen más nítida.':'No se pudo abrir la cámara. Revisa permisos o sube una foto.')}finally{if(url)URL.revokeObjectURL(url)}
 }
 return <section className="v6"><h1>Escanear etiqueta</h1><p className="desc">Lee un QR de Planta, una etiqueta de Almacén o un código de barras asociado. La imagen se procesa en el dispositivo.</p><div className="box"><div className="v6actions"><button className="action" onClick={()=>on?stop():start()}>{on?'Detener cámara':'Abrir cámara'}</button><label className="sub">Leer imagen<input type="file" className="sr-only" accept="image/*" onChange={e=>{if(e.target.files[0])start(e.target.files[0]);e.target.value=''}}/></label></div>
 <video muted playsInline ref={video} hidden={!on} style={{maxWidth:'100%',maxHeight:'40vh'}}/><form className="spread" onSubmit={e=>{e.preventDefault();find(q)}}><input className="pick grow" required value={q} onChange={e=>set(e.target.value)} placeholder="Ej. EO-0001 o H-C5"/><button className="action">Abrir ficha</button></form>
 <p role="status">{msg}</p><p>Para probar, usa el QR de la primera ficha del catálogo o escribe su código.</p><Label m={d.mats[0]} d={d}/></div></section>
}
export function Operations({path,d}){
 if(path==='herramientas')return <Gear d={d}/>
 if(path==='reposicion')return <Restock d={d}/>
 if(path==='escanear')return <Scan d={d}/>
 return null
}
