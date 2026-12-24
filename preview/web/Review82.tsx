import {useState} from 'react'
import {Link} from 'react-router-dom'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {move} from './inventory'
import {logChange} from './quality83'
import {session} from './session81'

import {review} from './reviewQueue'
export {review}
export function Review82({d,save,edit,select}){
 const {tools,lengths,balances,omitted,total}=review(d)
 const documental=(d.tools||[]).filter(t=>t.evidencia107)
 const casos=!!documental.length&&<details className="clear82"><summary>Conciliadas con el Excel · {documental.length}</summary>
 <p>Planta 2 · Se usa L como conteo documental y H solo como referencia. Sin comprobación física.</p>
 {documental.map(t=><p key={t.id}><Link to={'/almacen/herramientas/'+t.id}>{t.name} →</Link> {t.evidencia107}</p>)}</details>
 const sinConteo=d.mats.filter(m=>!m.stock.length)
 const pendientes=sinConteo.length>0&&<details className="clear82"><summary>Materiales sin conteo · {sinConteo.length}</summary>
 <p>Verifica si la ficha corresponde a un producto físico. No se supone saldo cero.</p>
 {sinConteo.map(m=><p key={m.id}><Link to={'/almacen/'+m.id}>{m.nombre} →</Link></p>)}</details>
 const [filter,set]=useState('Todo')
 const groups=[['Todo',total],['Herramientas',tools.length],['Medidas',lengths.length],['Sin conteo',omitted.length],['Saldos',balances.length]]
 const current=groups.some(([k,n])=>k===filter&&n)?filter:'Todo'
 const show=k=>current==='Todo'||k===current
 if(!total)return <>{casos}{pendientes}<p className="clear82">Sin revisiones abiertas de herramientas, medidas, filas sin conteo o saldos.</p></>
 return <section className="review82" aria-label="Revisiones del inventario">
 <header><h2>Revisiones abiertas <span>{total}</span></h2><small>Inventario actual · Todas las cargas</small></header>
 <p className="muted82">Confirma las cantidades físicas y las unidades. Las medidas observadas quedan fuera del saldo hasta que se revisen.</p>
 {casos}{pendientes}
 {tools.some(t=>t.source==='D51')&&tools.some(t=>t.source==='D58')&&<p className="muted82">Winchas de 5 m · Las dos filas de Planta 1 podrían referirse al mismo equipo. No se suman. Si son el mismo lote, registra el total en una sola ficha y verifica la otra antes de confirmarla.</p>}
 <div className="filters82">{groups.filter(([,n])=>n).map(([k,n])=><button key={k} aria-pressed={current===k} onClick={()=>set(k)}>{k} · {n}</button>)}</div>
 {show('Sin conteo')&&omitted.map(({name,msg,b})=><details className="case82" key={name}><summary><span><b>{name}</b><small>{msg.split(':')[0]} · Sin saldo registrado</small></span><strong>Revisar</strong></summary>
 <p>{b.name} · Verifica el conteo físico antes de registrarlo. El dato queda como movimiento manual independiente.</p>
 {edit&&<form className="fix82" onSubmit={e=>{
 e.preventDefault()
 const data=new FormData(e.currentTarget),qty=Number(data.get('qty')),unit=String(data.get('unit'))
 if(!Number.isSafeInteger(qty)||qty<0||!unit)return
 if(!confirm('¿Registrar '+qty+' ('+unit+') para '+name+'?'))return
 save(z=>{
 if(z.mats.some(m=>norm(m.nombre)===norm(name)))throw Error('Esta ficha ya existe. Registra el conteo desde su ficha en el catálogo.')
 const m={id:crypto.randomUUID(),nombre:name,tipo:msg.includes('«INSUMOS»')?'insumo':'accesorio',unidadCompra:unit,unidadConsumo:unit,unidad:unit,ubicacion:null,stock:[],imagenUrl:null,merma:0,factorConversion:1}
 z.mats.push(m);move(z,m,null,qty,'Conteo manual',b.name+' · '+session.id)
 },'Conteo registrado')
 }}><label>Cantidad<input type="number" name="qty" min="0" required/></label><label>Unidad<select name="unit" required defaultValue=""><option value="">Seleccionar</option>{['caja','unidad','par','paquete'].map(u=><option key={u}>{u}</option>)}</select></label><button className="action">Registrar conteo</button></form>}
 </details>)}
 {show('Medidas')&&lengths.map(p=><Link key={p.id} className="case82" to={'/almacen/retazos/'+p.mid}><span><b>{d.mats.find(m=>m.id===p.mid)?.nombre}</b><small>{p.n} × {p.l/1000} m · Fuera del saldo hasta confirmar la unidad</small></span><strong>Ver medidas →</strong></Link>)}
 {show('Saldos')&&balances.map(({b,f},i)=><button key={i} className="case82" onClick={()=>{select(b.id);requestAnimationFrame(()=>document.getElementById('balances82')?.scrollIntoView())}}><span><b>{f.material} {f.color}</b><small>{b.name} · {f.reason}</small></span><strong>Conciliar ↓</strong></button>)}
 {show('Herramientas')&&tools.map(t=><div key={t.id} className="case82 tool83"><Link to={'/almacen/herramientas/'+t.id}><span><b>{t.name}</b><small>{t.dept} · {t.source} = {t.count} {t.dept==='Planta 2'?' · H'+t.source.slice(1)+' = '+(t.alt??'sin dato'): ' · Posible duplicado'}</small></span><strong>Ver conteo →</strong></Link>
 {edit&&<details><summary>Confirmar aquí</summary><p>{t.remark}</p>
 <form className="fix82" onSubmit={e=>{
 e.preventDefault()
 const count=Number(new FormData(e.currentTarget).get('n'))
 if(!Number.isSafeInteger(count)||count<0||!confirm('¿Confirmar '+count+' · '+t.name+' en '+t.dept+'?'))return
 save(z=>{
 const now=z.tools.find(v=>v.id===t.id)
 if(!now||z.confirmed?.[t.id]!=null||now.count!==t.count||now.alt!==t.alt)throw Error('El conteo cambió. Revisa la ficha.')
 ;(z.confirmed??={})[t.id]=count
 z.lastConfirm=new Date().toISOString()
 logChange(z,{id:t.id,nombre:t.name},'Conteo confirmado · '+count+' · '+t.dept,session.id)
 },'Conteo confirmado')
 }}><label>Cantidad física<input name="n" type="number" min="0" required/></label><button className="action">Confirmar conteo</button></form></details>}</div>)}
 </section>
}
