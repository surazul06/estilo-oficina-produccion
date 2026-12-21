import {useState,useRef,useEffect} from 'react'
import {Link,Outlet,useLocation,useNavigate,useParams,useSearchParams,useOutletContext} from 'react-router-dom'
import {api,db,totals} from './api'
import {stages,shortages,ref,pending,remaining,due,capacity} from './purchasing85'
import {plan,linear,round} from './plan'
import {day} from './inventory'
import {rol} from './sesion'
import {puede,puedeVerPrecios} from '../../src/domain/permisos'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {esUnidadEntera} from '../../src/domain/unidades'
import {totalCompra,redondear2} from '../../src/domain/pagos'
import {PagosCompra} from '../../src/web/componentes/PagosCompra'
import {NuevoMaterial} from '../../src/web/componentes/NuevoMaterial'
import {Pic} from './Stockroom'
import icons from './ico.json'
const admin=rol==='admin',prices=puedeVerPrecios(rol),create=puede(rol,'pedido.crear'),receive=puede(rol,'recepcion.registrar')
const num=n=>n==null?'—':n.toLocaleString('es-PE',{maximumFractionDigits:4})
const units=(n,u)=>num(n)+' '+(n===1||!esUnidadEntera(u)?u:u+(['unidad','par'].includes(u)?'es':'s'))
const cash=n=>'S/ '+n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})
const date=at=>new Date(at).toLocaleDateString('es-PE',{timeZone:'America/Lima',day:'numeric',month:'short',year:'numeric'})
const step=u=>esUnidadEntera(u)?1:0.0001
const fields=e=>Object.fromEntries(new FormData(e.currentTarget))
const sum=(a,k)=>redondear2(a.reduce((n,x)=>n+x[k],0))
const path=p=>'/pedidos/'+p.id
const match=(q,...xs)=>norm(xs.join(' ')).includes(norm(q))
const stockLink=l=>'/almacen/movimientos/kardex/'+l.materialId
const expected=k=>k.plazoDias==null?null:day(Date.parse(k.fecha)+k.plazoDias*86400000)
const overdue=k=>due(k)>0&&expected(k)&&expected(k)<day(Date.now())
const taskNames=['Todos','Por cotizar','Por aprobar','Por recibir','Recibido','Anulado']
function Icon({name}){return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{__html:icons[name]}}/>}
function Badge({s}){return <span className="badge85" data-state={s}>{s}</span>}
function Header({title,sub,children=null}){return <div className="head85"><div><h1>{title}</h1><p>{sub}</p></div>{children}</div>}
function Blank({children}){return <div className="empty85"><Icon name="package-open"/>{children}</div>}
export function Supply(){
 const {pathname}=useLocation(),nav=useNavigate(),d=db(),{ks,history,prov}=totals(d)
 const [busy,wait]=useState(false),[err,say]=useState(''),lock=useRef(false)
 const alert=useRef(null)
 useEffect(()=>{if(err)alert.current?.scrollIntoView({block:'center'})},[err])
 async function run(fn,after?){
  if(lock.current)return
  lock.current=true;wait(true);say('')
  try{const result=await fn();after?.(result);return true}
  catch(e){say(e.message||'Revisa los datos.');return false}
  finally{wait(false);lock.current=false}
 }
 const send=(url,data,after?,method='POST')=>run(()=>api('/api/'+url,{method,body:JSON.stringify(data)}),after)
 const remove=(url,label)=>{if(confirm(label))return send(url,{},undefined,'DELETE')}
 const tabs=[['/pedidos','Pedidos','shopping-cart'],['/compras/pendientes','Pendientes','clipboard-list'],...(prices?[['/proveedores','Proveedores','warehouse'],['/compras/precios','Precios','history'],['/facturas','Comprobantes','sheet']]:[]),...(admin?[['/resumen','Resumen','layout-grid']]:[])]
 return <main className="buy85"><nav aria-label="Compras">{tabs.map(([to,label,name])=><Link key={to} to={to} aria-current={pathname===to||to==='/pedidos'&&(pathname.startsWith('/pedidos/')||pathname==='/compras'||pathname.startsWith('/compras/orden'))||to==='/compras/precios'&&pathname.startsWith('/materiales/')?'page':undefined}><Icon name={name}/>{label}</Link>)}</nav>
 {err&&<div className="error85" role="alert" ref={alert}>{err}<button onClick={()=>say('')}>Cerrar</button></div>}
 <Outlet context={{d,ks,history,prov,busy,send,remove,run,say,nav}}/></main>
}
function Search({q,set,placeholder}){return <label className="search85"><Icon name="search"/><input type="search" aria-label={placeholder} placeholder={placeholder} value={q} onChange={e=>set(e.target.value)}/></label>}
export function Board(){
 const {d,ks}=useOutletContext(),[q,set]=useState(''),[params,filter]=useSearchParams()
 const stage=params.get('estado')||'Todos',open=useLocation().pathname==='/compras/pendientes'
 const list=d.orders.filter(p=>!open||!['recibido','anulado'].includes(p.estado))
 const rows=list.filter(p=>(stage==='Todos'||stages(p).includes(stage))&&match(q,ref(p),p.proyecto,p.solicitante,p.nota,p.op,...p.lineas.flatMap(l=>[l.material,l.color,...l.compras.flatMap(k=>[k.proveedor,ref(k,'OC')]),...l.cotizaciones.map(x=>x.proveedor)])))
 const needs=shortages(d),late=ks.filter(overdue)
 return <>
 <Header title={open?'Pendientes de compra':'Compras'} sub="Solicitudes, órdenes y entregas de Almacén">{create&&<Link className="primary85" to="/pedidos/nuevo"><Icon name="plus"/>Nueva solicitud</Link>}</Header>
 <div className="metrics85">{taskNames.slice(0,open?4:5).map((s,i)=><button key={s} aria-pressed={stage===s} onClick={()=>filter(s==='Todos'?{}:{estado:s})}><Icon name={['boxes','clipboard-list','circle-alert','package','package-check'][i]}/><span>{s}</span><strong>{i===0?list.length:list.filter(p=>stages(p).includes(s)).length}</strong></button>)}</div>
 <div className="grid85"><section>
 <div className="strip85"><Search q={q} set={set} placeholder="Buscar material, proveedor, OP o código"/>{!open&&<select aria-label="Estado del pedido" value={stage} onChange={e=>filter({estado:e.target.value})}>{taskNames.map(s=><option key={s}>{s}</option>)}</select>}</div>
 <div className="box85 orders85"><div className="row85 labels85"><span>Solicitud · {rows.length}</span><span>Destino</span><span>Avance</span><span>Estado</span></div>
 {rows.map(p=>{
 const lines=p.lineas,progress=Math.round(100*lines.reduce((n,l)=>n+l.recibido/l.cantidad,0)/lines.length)
 return <Link key={p.id} className="row85" to={path(p)}><span><small>{ref(p)} · {date(p.creadoEn)}</small><b>{lines[0].material} {lines[0].color}{lines.length>1?' + '+(lines.length-1):''}</b></span><span>{p.proyecto||'Almacén'}<small>{p.op||p.solicitante}</small></span><span>{lines.length===1?num(lines[0].recibido)+' de '+units(lines[0].cantidad,lines[0].unidad):progress+' % · '+lines.length+' líneas'}<progress aria-label="Avance medio de recepción" value={progress} max="100"/></span><span>{stages(p).map(s=><Badge s={s} key={s}/>)}</span></Link>})}
 {!rows.length&&<Blank>{list.length?'No hay solicitudes para estos filtros.':open?'No hay solicitudes pendientes.':'Aún no hay solicitudes. Puedes empezar con los faltantes de Almacén.'}</Blank>}</div>
 <p className="hint85">Un pedido con varias líneas puede requerir más de una acción.</p>
 </section><aside>
 <section className="box85"><div className="between85"><h2>Reposición</h2><Badge s={needs.length+' líneas'}/></div>
 <p>Faltantes tras descontar las solicitudes abiertas.</p>
 {needs.slice(0,5).map(({m,color,need,available})=><Link className="need85" key={m.id+color} to={'/almacen/'+m.id}><Pic m={m}/><span><b>{m.nombre} {color}</b><small>Libre · {units(available,m.unidadCompra)}</small></span><strong>+{num(need)}</strong></Link>)}
 <Link className="soft85" to="/almacen/reposicion">Revisar reposición <Icon name="arrow-right"/></Link></section>
 <section className="box85"><h2>Entregas</h2><p>{ks.filter(k=>due(k)>0).length} órdenes abiertas · {late.length} vencidas con plazo informado</p>
 {late.slice(0,4).map(k=><Link key={k.id} className="need85" to={'/pedidos/'+k.pedidoId}>{ref(k,'OC')}{prices&&" · "+k.proveedor}</Link>)}<Link className="soft85" to="/almacen/recepciones">Recepciones de Almacén →</Link></section>
 {admin&&<Link className="summary85" to="/resumen"><span>Compras con IGV</span><strong>{cash(sum(ks,'total'))}</strong><span>Por pagar · {cash(sum(ks,'pendiente'))} ↗</span></Link>}</aside></div></>
}
export function Request(){
 const {d,send,busy,nav}=useOutletContext(),[params]=useSearchParams(),{mid}=useParams()
 const [q,set]=useState(''),[lines,update]=useState(()=>{const m=d.mats.find(x=>x.id===(mid||params.get('material')));return m?[build(m)]:[]})
 const [op,O]=useState(''),[project,P]=useState('')
 const ordenes=(d.production86||[]).filter(o=>!o.closed)
 function elegirOP(code){
  const anterior=ordenes.find(x=>x.code===op),actual=ordenes.find(x=>x.code===code)
  O(code)
  if(actual)P(actual.project)
  else if(anterior&&project===anterior.project)P('')
 }
 function build(m){return {key:crypto.randomUUID(),materialId:m.id,color:m.stock.length===1?m.stock[0].color||'':'',cantidad:''}}
 function add(m){
  const idx=lines.findIndex(x=>x.materialId===m.id)
  const i=(linear(m)||m.stock.length===1)&&idx>=0?idx:lines.length
  if(i===lines.length)update([...lines,build(m)])
  set('')
  requestAnimationFrame(()=>document.querySelector('#request85 [name=qty'+i+']')?.focus())
 }
 function change(i,values){update(lines.map((x,j)=>i===j?{...x,...values}:x))}
 if(!create)return <Blank>Sin permiso para solicitar materiales.</Blank>
 function submit(e){
 e.preventDefault()
 const body=fields(e)
 if(lines.some(l=>plan(d,d.mats.find(m=>m.id===l.materialId),l.color).inbox>0)&&!confirm('Hay solicitudes abiertas para estos materiales. ¿Registrar un pedido adicional?'))return
 send('pedidos',{...body,lineas:lines.map(l=>({...l,cantidad:Number(l.cantidad)}))},p=>nav(path(p)))
 }
 return <><Header title="Nueva solicitud" sub="Consulta el saldo libre antes de pedir."/><div className="grid85"><section className={lines.length?"conLineas101":""}>
 <div className="box85"><Search q={q} set={set} placeholder="Buscar por material, ubicación o código"/>
 {d.mats.filter(m=>match(q,m.nombre,m.ubicacion,d.bars?.[m.id])).slice(0,q?12:3).map(m=><button className="need85" key={m.id} onClick={()=>add(m)}><Pic m={m}/><span>{m.nombre}<small>{m.ubicacion||'Sin ubicación'} · {m.unidadCompra}</small></span><Icon name="plus"/></button>)}
 <details><summary>Crear material en Almacén</summary><NuevoMaterial alCrear={()=>add(db().mats.at(-1))}/></details></div>
 <form id="request85" onSubmit={submit} data-draft84={!!lines.length||!!op||!!project}>
 {lines.map((line,i)=>{
 const m=d.mats.find(x=>x.id===line.materialId),a=plan(d,m,line.color)
 return <div className="box85" key={line.key}><div className="between85"><h2>{m.nombre}</h2><button type="button" onClick={()=>update(lines.filter(x=>x.key!==line.key))}>Quitar</button></div>
 <div className="fields85"><label>Color o acabado<input list={line.key} value={line.color} readOnly={linear(m)} onChange={e=>change(i,{color:e.target.value})}/></label><datalist id={line.key}>{m.stock.map(s=><option key={s.color} value={s.color||''}/>)}</datalist>
 <label>Cantidad ({m.unidadCompra})<input inputMode={step(m.unidadCompra)===1?'numeric':'decimal'} name={'qty'+i} required type="number" min={step(m.unidadCompra)} step={step(m.unidadCompra)} value={line.cantidad} onChange={e=>change(i,{cantidad:e.target.value})}/></label></div>
 <p>Libre · {num(a.available)} {m.unidadCompra} · En pedido · {num(a.inbox)} · Reposición sugerida · {num(a.need)}</p>
 {a.need>0&&!d.pendingLengths.some(x=>x.mid===m.id)&&<button type="button" className="sugerir101" onClick={()=>change(i,{cantidad:String(a.need)})}>Usar sugerencia · {units(a.need,m.unidadCompra)}</button>}
 {a.inbox>0&&<Badge s="Ya hay un pedido abierto"/>}</div>})}</form></section>
 <aside><div className="box85"><h2>Destino · {lines.length} líneas</h2><p>Deja el proyecto vacío para reponer Almacén.</p>
 <label>Orden de producción<input form="request85" name="op" list="ordenes101" value={op} onChange={e=>elegirOP(e.target.value)} maxLength={60} placeholder="Opcional"/></label>
 <datalist id="ordenes101">{ordenes.map(x=><option key={x.id} value={x.code}>{x.project}</option>)}</datalist>
 <label>Proyecto<input form="request85" list="works85" name="project" value={project} onChange={e=>P(e.target.value)} readOnly={ordenes.some(x=>x.code===op)} maxLength={100} placeholder="Reposición de Almacén"/></label>
 <datalist id="works85">{[...new Set([...(d.projects94||[]).map(p=>p.nombre),...(d.reservas||[]).map(r=>r.project),...d.orders.map(p=>p.proyecto)].filter(Boolean))].map(k=><option key={k}>{k}</option>)}</datalist>
 <label>Nota<input form="request85" name="nota" maxLength={250}/></label>
 <button form="request85" className="primary85" disabled={busy||!lines.length}>Crear solicitud</button></div></aside></div></>
}
export function Order(){
 const {id}=useParams(),{d,remove,prov}=useOutletContext(),p=d.orders.find(x=>x.id===id)
 if(!p)return <Blank>Solicitud no encontrada. <Link to="/pedidos">Volver</Link></Blank>
 return <><Link className="back85" to="/pedidos">← Pedidos</Link>
 {d.production86?.filter(o=>o.id===p.productionId||norm(o.code)===norm(p.op||'')).map(o=><Link className="soft85" key={o.id} to={'/produccion/'+o.id}>Producción · {o.code} →</Link>)}
 <Header title={ref(p)+' · '+(p.proyecto||'Almacén')} sub={[p.op,p.solicitante,date(p.creadoEn),p.nota].filter(Boolean).join(' · ')}><div>{stages(p).map(s=><Badge s={s} key={s}/>)}</div></Header>
 <datalist id="suppliers85">{prov.map(v=><option key={v.id} value={v.nombre}/>)}</datalist>
 {p.lineas.map(l=><Line key={l.id} p={p} l={l} m={d.mats.find(x=>x.id===l.materialId)}/>)}
 {puede(rol,'pedido.corregir')&&!p.cancelado&&p.lineas.every(l=>!pending(l)&&!l.comprado&&(admin||!l.cotizaciones.length&&!l.proposals?.length&&!l.compras.length))&&<button className="danger85" onClick={()=>remove('pedidos/'+p.id,'¿Cancelar la solicitud y retirar sus cantidades pendientes?')}>Cancelar solicitud</button>}</>
}
function Line({p,l,m}){
 const {d,send,busy,remove}=useOutletContext(),a=plan(d,m,l.color),r=pending(l),url='pedidos/lineas/'+l.id
 const editable=puede(rol,'pedido.corregir')&&!p.cancelado&&!r
 const options=[...l.cotizaciones].sort((x,y)=>x.precioConIgv-y.precioConIgv)
 const best=options.find(q=>capacity(l,q)>=remaining(l)&&remaining(l)>0)
 function quoteForm(e){
 e.preventDefault()
 const f=fields(e),form=e.currentTarget
 send(url+'/cotizaciones',{proveedor:{nombre:f.proveedor},incluyeIgv:!!f.igv,precioUnitario:+f.precio,cantidadDisponible:f.disponible?+f.disponible:null,plazoDias:f.plazo?+f.plazo:null,referencia:f.referencia},()=>{form.reset();form.closest('details').open=false})
 }
 return <section className="box85 line85">
 <div className="linehead85"><Pic m={m}/><div><h2>{l.material} {l.color}</h2><p>{m.ubicacion||'Sin ubicación'} · Libre {num(a.available)} {l.unidad} · Reservado {num(a.res)}</p></div>
 <Link to={stockLink(l)}>Kardex ↗</Link><Link to={'/almacen/'+m.id}>Ficha ↗</Link></div>
 <div className="flow85">{[['Solicitado',l.cantidad],['Aprobado',l.comprado],['Recibido',l.recibido],['Por recibir',round(l.comprado-l.recibido)]].map(([s,n])=><div key={s}><small>{s}</small><b>{num(n)} {l.unidad}</b></div>)}</div>
 {editable&&<details><summary>Corregir solicitud</summary><form className="fields85" onSubmit={e=>{e.preventDefault();send(url,{cantidad:+fields(e).n},undefined,'PATCH')}}><label>Cantidad solicitada<input required name="n" type="number" min={Math.max(l.comprado,step(l.unidad))} step={step(l.unidad)} defaultValue={l.cantidad}/></label><button className="soft85">Actualizar cantidad</button>
 {p.lineas.length>1&&!l.compras.length&&!l.proposals?.length&&(admin||!l.cotizaciones.length)&&<button className="danger85" type="button" onClick={()=>remove(url,'¿Quitar este material?')}>Quitar línea</button>}</form></details>}
 {prices&&!p.cancelado&&<><div className="between85"><h3>Cotizaciones · {options.length}</h3><Link to={'/materiales/'+l.materialId+'/precios'}>Historial de precios →</Link></div>
 {options.map(q=>{
 const max=capacity(l,q)
 return <div key={q.id} className="quote85"><span><b>{q.proveedor}</b><small>{q.referencia||date(q.fecha)}</small>{q===best&&<Badge s="Menor precio con cobertura"/>}</span>
 <span><b>S/ {num(q.precioConIgv)}</b><small>Con IGV por {l.unidad}</small></span>
 <span>{q.cantidadDisponible==null?'Sin confirmar':num(q.cantidadDisponible)+' '+l.unidad}<small>{q.plazoDias==null?'Sin plazo':q.plazoDias+' días'}</small></span>
 {admin&&max>0&&!r&&<form onSubmit={e=>{e.preventDefault();send(url+'/propuestas',{quoteId:q.id,cantidad:+fields(e).n})}}><input aria-label={'Proponer cantidad de '+q.proveedor} type="number" name="n" min={step(l.unidad)} max={max} step={step(l.unidad)} defaultValue={max} key={max} required/><button className="soft85" disabled={busy}>Proponer</button></form>}
 {admin&&!l.proposals?.some(x=>x.quoteId===q.id)&&<button className="danger85" onClick={()=>remove('cotizaciones/'+q.id,'¿Retirar la cotización?')}>Retirar</button>}</div>})}
 {admin&&!r&&remaining(l)>0&&<details open={!options.length} className="offer85"><summary>＋ Agregar cotización</summary><form className="fields85" onSubmit={quoteForm}>
 <label>Proveedor<input required name="proveedor" list="suppliers85" maxLength={100}/></label><label>Precio unitario (S/)<input required type="number" min="0" step=".0001" name="precio"/></label>
 <label>Disponible ({l.unidad})<input name="disponible" type="number" min={step(l.unidad)} step={step(l.unidad)} placeholder="Sin confirmar"/></label>
 <label>Plazo en días<input name="plazo" type="number" min="0" max="3650"/></label><label>Referencia<input name="referencia" maxLength={140}/></label>
 <label><input type="checkbox" name="igv" defaultChecked/> Precio incluye IGV</label><button className="primary85" disabled={busy}>Guardar cotización</button></form></details>}
 {r&&<div className="approval85"><Badge s="Por aprobar"/><h3>{r.proveedor} · {num(r.cantidad)} {l.unidad} · {cash(totalCompra(r.cantidad,r.precioUnitario,r.incluyeIgv))} con IGV</h3><p>Propuesta de {r.by} · La aprobación crea una orden interna de prueba.</p>
 {admin&&<div className="strip85"><button className="primary85" disabled={busy} onClick={()=>{if(confirm('¿Aprobar esta orden interna de prueba para '+r.proveedor+'?'))send(url+'/decision',{proposalId:r.id,approve:true})}}>Aprobar orden</button>
 <form className="strip85" onSubmit={e=>{e.preventDefault();send(url+'/decision',{proposalId:r.id,approve:false,reason:fields(e).reason})}}><input name="reason" required placeholder="Motivo del rechazo" maxLength={180}/><button className="danger85">Rechazar</button></form></div>}</div>}
 {l.proposals?.filter(x=>x.status).map(x=><small key={x.id}>{x.status} · {x.proveedor} · {x.decidedBy} · {date(x.decidedAt)} {x.reason}</small>)}</>}
 {l.compras.map(k=><Purchase key={k.id} {...{k,l,p,m}}/>)}</section>
}
function Purchase({k,l,p,m}){
 const {send,remove,busy,run,say}=useOutletContext()
 const [length,setLength]=useState(m.standard||''),[pieces,setPieces]=useState(1)
 const n=linear(m)?round(Number(length)*Number(pieces)/1000):due(k)
 function submit(e){
 e.preventDefault();const f=fields(e),form=e.currentTarget
 const cantidad=linear(m)?n:+f.cantidad
 if(!confirm('¿Ingresar '+units(cantidad,l.unidad)+' de '+l.material+' al stock de Almacén?'))return
 send('compras/'+k.id+'/recepciones',{cantidad,guia:f.guia,length:+length,pieces:+pieces},()=>{form.reset();setPieces(1);setLength(m.standard||'')})
 }
 return <article className="oc85">
 <div className="between85"><h3>{ref(k,'OC')} {prices&&' · '+k.proveedor}</h3><Badge s={k.anulada?'Anulado':due(k)===0?'Recibido':overdue(k)?'Vencida':'Por recibir'}/></div>
 <p>Recepción · {num(k.recibido)} de {units(k.cantidad,l.unidad)} {prices&&' · '+cash(k.total)+' con IGV'} {expected(k)&&' · Entrega prevista '+expected(k)}</p>
 {!k.anulada&&<>
 {prices&&<Link to={'/compras/orden/'+k.id}>Ver orden e imprimir ↗</Link>}
 {k.recepciones.map(x=><div key={x.id} className="between85"><span>{date(x.fecha)} · {units(x.cantidad,l.unidad)} · {x.by} {x.guia} {x.pieces&&' · '+x.pieces+' × '+x.length+' mm'}</span>{x.anulada?'Anulada':receive&&<button className="danger85" onClick={()=>remove('recepciones/'+x.id,'¿Anular esta recepción y descontarla de Almacén?')}>Anular recepción</button>}</div>)}
 {receive&&due(k)>0&&!p.cancelado&&<form className="fields85" onSubmit={submit} key={k.recibido}>
 {linear(m)?<><label>Largo (mm)<input required type="number" min="1" max={m.standard||30000} value={length} onChange={e=>setLength(e.target.value)}/></label>
 <label>Piezas completas<input required type="number" min="1" value={pieces} onChange={e=>setPieces(e.target.value)}/></label><b>{num(n)} m de {num(due(k))} m pendientes</b></>:<label>Cantidad recibida ({l.unidad})<input type="number" required name="cantidad" step={step(l.unidad)} min={step(l.unidad)} max={due(k)} defaultValue={due(k)}/></label>}
 <label>Guía de remisión<input name="guia" maxLength={70} placeholder="Opcional"/></label>
 <button className="primary85" disabled={busy||linear(m)&&(!n||n>due(k))}>Recibir en Almacén</button></form>}
 {prices&&<details><summary>Pagos y comprobantes · Pagado {cash(k.pagado)}</summary>
 <PagosCompra compra={k} puedePagar={admin} puedeSubir={puede(rol,'comprobante.subir')} enviando={busy} ejecutar={run} alError={say} hermanas={p.lineas.flatMap(x=>x.compras.filter(o=>!o.anulada&&o.id!==k.id&&o.proveedorId===k.proveedorId).map(o=>({id:o.id,texto:x.material+' · '+ref(o,'OC')})))}/></details>}
 {admin&&!k.recibido&&!k.pagos.length&&!k.comprobantes.length&&<button className="danger85" onClick={()=>remove('compras/'+k.id,'¿Anular la orden y volver a solicitar la compra?')}>Anular orden</button>}</>}
 </article>
}
export function PurchasePrint(){
 const {id}=useParams(),{d,prov}=useOutletContext()
 const item=d.orders.flatMap(p=>p.lineas.flatMap(l=>l.compras.map(k=>({p,l,k})))).find(x=>x.k.id===id)
 if(!prices||!item)return <Blank>Orden no disponible</Blank>
 const {p,l,k}=item,v=prov.find(x=>x.id===k.proveedorId)
 return <article className="box85 paper85"><Header title={'Estilo Oficina · '+ref(k,'OC')} sub="Orden interna de prueba · Sin validez comercial"/>
 <h2>{k.anulada?'ANULADA':k.proveedor}</h2><p>{[v?.ruc,v?.contacto,v?.telefono].filter(Boolean).join(' · ')}</p>
 <p>{date(k.fecha)} · {ref(p)} · {p.proyecto||'Almacén'} {p.op} · Aprobó {k.by||'Sin referencia'}</p>
 <div className="flow85"><div><small>Material</small>{l.material} {l.color}</div><div><small>Cantidad</small>{num(k.cantidad)} {l.unidad}</div><div><small>Unitario con IGV</small>S/ {num(k.precioConIgv)}</div><div><small>Total con IGV</small>{cash(k.total)}</div></div>
 <p>Entrega prevista · {expected(k)||'Por acordar'}</p>
 <div className="between85"><Link to={path(p)}>← Volver a la solicitud</Link><button className="primary85" onClick={()=>window.print()}>Imprimir orden</button></div></article>
}
function VendorForm({v=null}){
 const {send,busy}=useOutletContext()
 if(!admin)return null
 return <details><summary>{v?'Editar datos':'＋ Nuevo proveedor'}</summary>
 <form className="fields85" onSubmit={e=>{e.preventDefault();const form=e.currentTarget
 send('proveedores'+(v?'/'+encodeURIComponent(v.id):''),fields(e),()=>{form.closest('details').open=false;if(!v)form.reset()},v?'PATCH':'POST')}}>
 {Object.entries({nombre:'Proveedor',ruc:'RUC',contacto:'Contacto',telefono:'Teléfono',nota:'Notas'}).map(([k,label])=><label key={k}>{label}<input required={k==='nombre'} readOnly={k==='nombre'&&!!v} defaultValue={v?.[k]||''} name={k} maxLength={k==='ruc'?11:120}/></label>)}
 <button disabled={busy} className="primary85">Guardar proveedor</button></form></details>
}
export function Suppliers(){
 const {prov,ks}=useOutletContext(),[q,set]=useState('')
 if(!prices)return <Blank>Sin acceso a proveedores</Blank>
 return <><Header title="Proveedores" sub={prov.length+' registros · Directorio de compras'}/><div className="box85"><Search q={q} set={set} placeholder="Buscar proveedor, contacto o RUC"/><VendorForm/></div>
 <div className="vendors85">{prov.filter(v=>match(q,v.nombre,v.contacto,v.ruc,v.telefono)).map(v=><article key={v.id} className="box85">
 <h2>{v.nombre}</h2><p>{[v.ruc,v.contacto,v.telefono].filter(Boolean).join(' · ')||'Contacto por completar'}</p><p>{v.nota}</p>
 <b>{v.compras} órdenes · {cash(sum(ks.filter(k=>k.proveedorId===v.id),'total'))}</b>
 <p>Última compra · {v.ultimaCompra?date(v.ultimaCompra):'Sin compras'}</p><VendorForm v={v}/></article>)}</div></>
}
export function Prices(){
 const {d,history}=useOutletContext(),[q,set]=useState(''),{id}=useParams(),[kind,filter]=useState('')
 if(!prices)return <Blank>Sin acceso a precios</Blank>
 const rows=history.filter(x=>(!id||x.materialId===id)&&(!kind||x.tipo===kind)&&match(q,x.proveedor,x.color,d.mats.find(m=>m.id===x.materialId).nombre))
 return <><Header title={id?d.mats.find(m=>m.id===id)?.nombre:'Historial de precios'} sub="Precios unitarios en soles con IGV. Las cotizaciones se distinguen de las órdenes aprobadas.">{id&&<Link to="/compras/precios">Todos los materiales</Link>}</Header>
 <div className="strip85"><Search q={q} set={set} placeholder="Buscar material, color o proveedor"/><select aria-label="Origen de precio" onChange={e=>filter(e.target.value)}><option value="">Todos</option><option value="compra">Compras</option><option value="cotizacion">Cotizaciones</option></select></div>
 <section className="box85 orders85">{rows.map(x=>{
 const m=d.mats.find(m=>m.id===x.materialId)
 const prev=rows.find(y=>y.materialId===x.materialId&&y.color===x.color&&y.fecha<x.fecha&&y.tipo==='compra')
 return <Link className="row85" key={x.id} to={'/pedidos/'+x.orderId}><span><b>{m.nombre} {x.color}</b><small>{date(x.fecha)}</small></span><span>{x.proveedor}</span><span>{x.tipo==='compra'?'Orden aprobada':'Cotización'}</span><span><b>S/ {num(x.precio)} / {m.unidadCompra}</b>{prev&&<small>Compra previa · S/ {num(prev.precio)}</small>}</span></Link>})}
 {!rows.length&&<Blank>Sin precios registrados para esta selección.</Blank>}</section></>
}
export function Finance(){
 const {ks,d}=useOutletContext()
 if(!admin)return <Blank>Resumen reservado a administración</Blank>
 const groups=[...new Set(ks.map(k=>k.destino))]
 return <><Header title="Resumen de compras" sub="Órdenes vigentes con IGV · Importes en soles"/><div className="metrics85">
 {[['Comprado',cash(sum(ks,'total'))],['Pagado',cash(sum(ks,'pagado'))],['Por pagar',cash(sum(ks,'pendiente'))],['Sin comprobante',ks.filter(k=>k.sinComprobante).length]].map(([t,n])=><div key={t}><small>{t}</small><strong>{n}</strong></div>)}</div>
 <div className="grid85"><section className="box85"><h2>Pagos pendientes</h2>
 {ks.filter(k=>k.pendiente>0).map(k=><Link className="need85" key={k.id} to={'/pedidos/'+k.pedidoId}><span>{k.proveedor}<small>{ref(k,'OC')} · {k.destino}</small></span><b>{cash(k.pendiente)}</b></Link>)}
 {!ks.some(k=>k.pendiente>0)&&<p>Sin pagos pendientes.</p>}</section>
 <aside><section className="box85"><h2>Compras por destino</h2>{groups.map(g=>{const list=ks.filter(k=>k.destino===g);return <div className="between85" key={g}><span>{g}<small>{list.length} órdenes · Pagado {cash(sum(list,'pagado'))}</small></span><b>{cash(sum(list,'total'))}</b></div>})}</section>
 <Link className="soft85" to="/facturas">{d.docs.filter(f=>f.estado!=='controlado').length} comprobantes por revisar →</Link></aside></div></>
}
