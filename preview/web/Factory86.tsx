import {Despacho103} from './Despacho103'
import {CampoProyecto} from './Gestion94'
import {useState} from 'react'
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {puede} from '../../src/domain/permisos'
import {rol} from './sesion'
import {db,api,totals} from './api'
import {linear} from './plan'
import {coverage} from './coverage86'
import {Pic} from './Stockroom'
import {Reservations} from './Daily84'
import {save} from './WarehouseTools'
import {ref,stages} from './purchasing85'

const edit=puede(rol,'stock.editar')
const path=o=>'/produccion/'+o.id
const num=x=>x==null?'—':x.toLocaleString('es-PE',{maximumFractionDigits:4})
const qty=(n,u)=>num(n)+' '+(n===1?u:['unidad','par'].includes(u)?u+'es':['corte','plancha','pieza','juego','barra','bolsa','caja','paquete','rollo','tubo'].includes(u)?u+'s':u)
const day=s=>s?s.split('-').reverse().join('/'):'Sin fecha'
const tone=s=>['Revisar','Faltantes'].includes(s)?'warn86':['Reservada','Entregada'].includes(s)?'ok86':''
const Back=()=> <Link to="/produccion">← Órdenes de producción</Link>

export function Factory(){
 const {id}=useParams(),go=useNavigate(),[error,setError]=useState('')
 const d=db();totals(d)
 const ops=d.production86||[],o=ops.find(x=>x.id===id)
 async function run(action='',data={}){
  setError('')
  try{
   const result=await api('/api/produccion'+(o?'/'+id+'/'+action:''),{method:'POST',body:JSON.stringify(data)})
   if(!o)go(path(result))
   else if(action==='purchase')go('/pedidos/'+result.id)
  }catch(e){setError(e.message);window.scrollTo(0,0)}
 }
 return <main className="buy85 fab86">
 {error&&<p className="error85" role="alert">{error}</p>}
 {!id?<List d={d} ops={ops}/>:id==='nueva'&&edit?<New d={d} run={run}/>:o?<Detail {...{d,o,run}}/>:<Back/>}
 </main>
}
function List({d,ops}){
 const [params]=useSearchParams()
 const [q,Q]=useState(''),[filter,F]=useState(params.has('faltantes')?'Con faltantes':'Todas')
 const cards=ops.map(o=>({o,...coverage(d,o)}))
 const groups={'Todas':()=>true,'Con faltantes':c=>!c.o.closed&&c.rows.some(r=>r.request||r.blocked),'Por reservar':c=>!c.o.closed&&c.rows.some(r=>r.take&&!r.blocked),'En compra':c=>!c.o.closed&&c.rows.some(r=>r.incoming),'Cerradas':c=>!!c.o.closed}
 const shown=cards.filter(groups[filter]).filter(({o,rows})=>norm([o.code,o.product,o.project,...rows.map(r=>r.m.nombre)].join(' ')).includes(norm(q)))
 return <>
 <div className="head85"><div><h1>Producción</h1><p>Disponibilidad de materiales por orden de trabajo</p></div>{edit&&<Link className="primary85" to="/produccion/nueva">＋ Nueva orden</Link>}</div>
 <Link className="soft85" to="/proyectos">Proyectos y clientes →</Link>
 <div className="metrics85">{Object.entries(groups).map(([key,test])=><button key={key} aria-pressed={filter===key} onClick={()=>F(key)}>{key}<strong>{cards.filter(test).length}</strong></button>)}</div>
 {edit&&<Link className="soft85" to="/productos">Crear OP desde un producto y su lista de materiales →</Link>}
 <Link className="soft85" to="/planta">Calendario y control de planta →</Link>
 <div className="grid85"><section>
 <input type="search" aria-label="Buscar orden" placeholder="Buscar OP, proyecto, producto o material" value={q} onChange={e=>Q(e.target.value)}/>
 {!shown.length&&<div className="box85"><h2>{ops.length?'Sin coincidencias':'Prepara tu primera orden'}</h2><p>{ops.length?'Revisa los filtros de búsqueda.':'Indica el proyecto, el producto y sus cantidades totales de material. Podrás revisar el saldo antes de reservar o solicitar una compra.'}</p></div>}
 {shown.map(({o,state,rows,percent})=>{
 const n=rows.filter(r=>!r.need).length
 return <Link className="box85" to={path(o)} key={o.id}><div className="between85"><b>{o.code} · {o.project}</b><span className={'pill86 '+tone(state)}>{state}</span></div><h2>{o.product}</h2><p>Entrega · {day(o.due)}</p>
 <progress max={100} value={percent} aria-label="Materiales cubiertos"/><div className="between85"><small>{percent} % de cobertura · {n}/{rows.length} completas</small>Ver orden →</div></Link>})}
 </section><aside><div className="box85"><h2>Coordinación</h2><Link className="need85" to="/almacen/movimientos/reservas">Reservas y entregas →</Link><Link className="need85" to="/almacen/retazos">Piezas y retazos →</Link><Link className="need85" to="/pedidos">Solicitudes de compra →</Link></div>
 <p>Las órdenes pueden aparecer en varios filtros. Solo se incluyen las creadas en este entorno de prueba.</p></aside></div></>
}
function New({d,run}){
 const [lines,L]=useState([]),[q,Q]=useState('')
 const variants=d.mats.flatMap(m=>m.stock.map(s=>({m,color:s.color,key:JSON.stringify([m.id,s.color]),qty:s.cantidad})))
 const options=variants.filter(x=>norm([x.m.nombre,x.color,x.m.tipo].join(' ')).includes(norm(q))&&!lines.some(y=>y.key===x.key))
 function submit(e){
  e.preventDefault()
  const f=Object.fromEntries(new FormData(e.currentTarget))
  run('',{...f,lines:lines.map(({m,color},i)=>({mid:m.id,color,qty:+f['qty'+i],width:+f['width'+i],length:+f['length'+i],kerf:+f['kerf'+i]}))})
 }
 return <><Back/><div className="head85"><h1>Nueva orden de producción</h1></div>
 <Link className="soft85" to="/productos">Usar una ficha técnica en lugar de ingresar los materiales a mano →</Link>
 <form onSubmit={submit} data-draft84={!!lines.length}><div className="box85 fields85">
 <label>Código de OP<input required name="code" maxLength={60} placeholder="OP-001"/></label>
 <CampoProyecto d={d}/>
 <label>Producto o lote<input required name="product" maxLength={120} placeholder="20 escritorios"/></label>
 <label>Unidades del lote<input type="number" name="lote104" min="1" max="1000000" inputMode="numeric" step="1" required placeholder="Ej. 20"/></label>
 <label>Entrega prevista<input type="date" name="due"/></label></div>
 <p>Usa el mismo código para vincular pedidos y reservas anteriores de esa OP. Revisa el código antes de guardar.</p>
 <div className="grid85"><section className="box85"><h2>Materiales del lote · {lines.length}</h2><p>Ingresa cantidades totales. Para tubos y perfiles agrupa los cortes de un mismo largo por material y color.</p>
 {lines.map(({m,color,key},i)=><article key={key}><div className="between85"><b>{m.nombre} {color}</b><button className="danger85" type="button" onClick={()=>L(lines.filter(x=>x.key!==key))}>Quitar</button></div>
 <div className="fields85"><label>{linear(m)?'N.º de cortes':'Cantidad · '+m.unidadCompra}<input inputMode={linear(m)?'numeric':'decimal'} required type="number" min={linear(m)?1:0.0001} step={linear(m)?1:'any'} name={'qty'+i}/></label>
 {m.tipo==='melamina'&&<><label>Retazo · largo opcional (mm)<input min="1" type="number" name={'length'+i}/></label><label>Retazo · ancho opcional (mm)<input min="1" type="number" name={'width'+i}/></label><small>Busca sobrantes sin rotación. El conteo de planchas se mantiene separado.</small></>}
 {linear(m)&&<><label>Largo por corte (mm)<input type="number" min="1" max={m.standard||30000} required name={'length'+i}/></label><label>Disco (mm)<input required type="number" min="0" max="50" name={'kerf'+i} defaultValue="3"/></label></>}</div></article>)}
 {lines.length>0&&<button className="primary85">Crear orden y revisar saldos</button>}</section>
 <aside className="box85"><h2>Agregar de Almacén</h2><input type="search" placeholder="Buscar material o color" value={q} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}} onChange={e=>Q(e.target.value)}/>
 {options.slice(0,8).map(x=><button className="need85" key={x.key} type="button" onClick={e=>{const form=e.currentTarget.form;L([...lines,x]);Q('');requestAnimationFrame(()=>form.elements.namedItem('qty'+lines.length)?.focus())}}><Pic m={x.m}/><span>{x.m.nombre} {x.color}<small>Físico · {num(x.qty)} {x.m.unidadCompra}</small></span>＋</button>)}
 {!options.length&&<p>Sin más coincidencias. Comprueba el conteo en Almacén.</p>}</aside></div></form></>
}
function Detail({d,o,run}){
 const {percent,rows,state,reservations,orders,delivered}=coverage(d,o)
 const ready=rows.filter(r=>r.take&&!r.blocked),buy=rows.filter(r=>r.request)
 const [tab,T]=useState('Materiales')
 const act=(action,msg)=>{if(confirm(msg))run(action)}
 return <><Back/><div className="head85"><div><p>{o.code} · {o.project}</p><h1>{o.product}</h1><p>Entrega · {day(o.due)} · Creada por {o.by}</p></div><b className={'pill86 '+tone(state)}>{state}</b></div>
 <div className="grid85"><section>
 {o.bom87&&<Link className="soft85" to={'/productos/'+o.bom87.productId+'/'+o.bom87.rev}>Ficha técnica · Rev. {o.bom87.rev} · {o.bom87.units} unidades →</Link>}
 <Link className="soft85" to={'/planta/'+o.id}>Planificar y registrar avances en Planta →</Link>
 <Despacho103 key={o.id} {...{d,o,run}}/>
 <div className="tabs86">{['Materiales','Entregas','Compras'].map((x,i)=><button key={x} aria-pressed={x===tab} onClick={()=>T(x)}>{x} · {[rows.length,reservations.length,orders.length][i]}</button>)}</div>
 {tab==='Entregas'?<Reservations d={{...d,reservas:reservations}} save={save} edit={edit&&!o.closed}/>:tab==='Compras'?<div className="box85">{!orders.length&&'Sin solicitudes vinculadas.'}{orders.map(p=><Link className="need85" key={p.id} to={'/pedidos/'+p.id}>{ref(p)} · {stages(p).join(' / ')} →</Link>)}</div>:rows.map(r=>{
 const {m,l}=r,bars=linear(m),u=m.unidadCompra
 return <article className="box85" key={JSON.stringify([m.id,l.color])}>
 <Link className="need85" to={'/almacen/'+m.id}><Pic m={m}/><span><h3>{m.nombre} {l.color}</h3><small>{bars?l.qty+' cortes × '+l.length+' mm · disco '+l.kerf+' mm':qty(l.qty,u)} · {m.ubicacion||'Sin ubicación'}</small></span>→</Link>
 <div className="values86">{[['Libre ('+u+')',r.available],['Reservado',r.locked],['Entregado',r.delivered],['En pedido ('+u+')',r.incoming]].map(([title,v])=><div key={title}><small>{title}</small><b>{num(v)}</b></div>)}</div>
 {bars&&<p>Reserva y entrega expresadas en cortes posibles sobre piezas completas.</p>}
 {r.blocked?<p className="warn86">{r.blocked} en Almacén antes de continuar.</p>:<>
 {r.picks.map(p=><p key={p.pid}>Usar {p.n} × {p.length} mm para {p.cuts} corte(s)</p>)}
 {r.take>0&&<p className="ok86">Por reservar · {qty(r.take,bars?'corte':u)}</p>}
 {r.request>0&&<p className="warn86">Solicitar · {qty(r.request,u)}{bars&&m.standard?' en barras de '+m.standard+' mm':''}</p>}
 {r.left>0&&r.incoming>0&&<p>Al recibir, revisa {bars?'los largos y ':''}el saldo antes de reservar.</p>}
 {!r.need&&<p className="ok86">Requerimiento cubierto</p>}</>}
 {r.other>0&&<Link to="/pedidos">Otros pedidos · {num(r.other)} {u} sin asignar a esta OP →</Link>}
 {(bars||m.tipo==='melamina')&&<Link className="soft85" to={'/almacen/retazos/'+m.id+'?'+new URLSearchParams({op:o.code,color:l.color||'',l:String(l.offcut?.l||l.length||''),w:String(l.offcut?.w||''),k:String(l.kerf??3)})}>{bars?'Ver piezas':r.scraps.reduce((n,p)=>n+p.n,0)+' retazos '+(l.offcut?'para '+l.offcut.l+' × '+l.offcut.w+' mm':'· revisar dimensiones')} →</Link>}
 </article>})}</section>
 <aside className="box85"><h2>{percent} % de cobertura</h2><p>Promedio por línea · {rows.filter(r=>!r.need).length}/{rows.length} completas</p>
 <progress aria-label="Cobertura" value={percent} max={100}/>
 {edit&&o.closed&&!d.despachos103?.some(x=>x.op===o.id&&!x.anula&&!d.despachos103.some(a=>a.anula===x.id))&&<button className="soft85" onClick={()=>act('reopen','¿Reabrir la preparación?')}>Reabrir preparación</button>}
 {edit&&!o.closed&&<>
 {ready.length>0&&<button className="primary85" onClick={()=>act('reserve','¿Reservar el saldo propuesto para '+o.code+'? Los tubos y perfiles se apartan por pieza completa.')}>Reservar disponibles · {ready.length}</button>}
 {buy.length>0&&<button className="soft85" onClick={()=>act('purchase','¿Enviar a Compras estos faltantes de '+o.code+'?\n'+buy.map(r=>r.m.nombre+' '+(r.l.color||'')+' · '+qty(r.request,r.m.unidadCompra)).join('\n'))}>Solicitar faltantes · {buy.length}</button>}
 {reservations.length>0&&<button className="soft85" onClick={()=>T('Entregas')}>Gestionar entregas</button>}
 {delivered&&<button className="primary85" onClick={()=>act('close','¿Cerrar la preparación de materiales de esta OP?')}>Cerrar preparación</button>}</>}
 <p>Reservar aparta el material. La entrega descuenta stock y queda registrada en el Kardex. Solo se descuentan los pedidos de esta OP del faltante.</p></aside></div></>
}
