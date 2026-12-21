import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {db,totals} from './api'
import {area} from './sesion'
import {team,session,replica,request,write} from './session81'
import {inspect} from './overview90'
import {clave98} from "./gestion98"
import {stages,ref} from './purchasing85'
import {linked} from './coverage86'
import {areas97,habilitado97,paso97} from '../server/ops97.mjs'
import {normalizarTexto as norm} from '../../src/domain/texto'
import './seguimiento97.css'

export function Seguimiento(){
 const admin=team&&!replica&&area==='admin'
 const [usuarios,U]=useState([]),[error,E]=useState(''),[q,Q]=useState(''),[f,F]=useState('Abiertas'),[editar,A]=useState('')
 useEffect(()=>{if(admin)request('members').then(r=>U(r.members)).catch(e=>E(e.message))},[])
 const d=db()
 totals(d)
 const r=inspect(d)
 const lista=r.jobs.map(j=>{
  const pedidos=d.orders.filter(p=>linked(j.o,p)&&!p.cancelado)
  const paso=paso97(j,pedidos.flatMap(p=>stages(p).map(estado=>({estado,id:p.id}))))
  const equipo=(d.asignaciones97||[]).filter(x=>x.op===j.o.id)
  const vigente=x=>!d.disabled91?.includes(x.id)&&(!usuarios.length||habilitado97(usuarios.find(u=>u.id===x.id),x.area,d))
  const responsable=equipo.find(x=>x.area===paso.area&&vigente(x))?.id
  return {...j,pedidos,paso,equipo,responsable,vigente}
 }).sort((a,b)=>(a.o.due||'9999').localeCompare(b.o.due||'9999'))
 const filtros={'Abiertas':x=>x.paso.area,'Mi turno':x=>x.responsable&&x.responsable===session?.id,'Sin responsable':x=>x.paso.area&&!x.responsable,'Finalizadas':x=>!x.paso.area}
 const visibles=lista.filter(filtros[f]).filter(x=>norm([x.o.code,x.o.project,x.o.product,...x.equipo.map(e=>e.id)].join(' ')).includes(norm(q)))
 function guardar(e,id){
  e.preventDefault()
  const fresh=db(),form=new FormData(e.currentTarget)
  const xs=(fresh.asignaciones97||[]).filter(x=>x.op!==id)
  for(const k of Object.keys(areas97)){
   const valor=form.get(k)
   if(valor)xs.push({op:id,area:k,id:valor})
  }
  try{
   write(JSON.stringify({...fresh,asignaciones97:xs}));A('');E('')
   window.dispatchEvent(new CustomEvent('saved',{detail:'Responsables actualizados'}))
  }catch(err){E(err.message)}
 }
 return <main className="hub90 seguimiento97"><div className="head90"><div><div className="eyebrow90">Operación piloto · {lista.length} {lista.length===1?'orden':'órdenes'}</div><h1>Seguimiento de órdenes</h1></div>
 {['admin','editor','almacen'].includes(area)&&<Link className="go90" to="/produccion/nueva">+ Nueva orden</Link>}</div>
 <div className="filtros97">{Object.entries(filtros).map(([k,fn])=><button key={k} aria-pressed={k===f} onClick={()=>{F(k);A('')}}>{k}<b>{lista.filter(fn).length}</b></button>)}</div>
 <input className="busca94" type="search" placeholder="Orden, proyecto o responsable" aria-label="Buscar orden" value={q} onChange={e=>Q(e.target.value)}/>
 {error&&<p role="alert">{error}</p>}
 {!visibles.length&&<section className="panel90"><h2>{lista.length?'Sin coincidencias':'Aún no hay órdenes'}</h2><p>{lista.length?'Cambia el filtro o el término de búsqueda.':'Crea una orden en Producción para asignar responsables y seguir materiales, compras y turnos.'}</p></section>}
 {visibles.map(({o,percent,finished,turns,paso,equipo,responsable,pedidos,vigente})=><section key={o.id} className="panel90 orden97">
 <div className="spread90"><Link to={'/produccion/'+o.id}><small>{o.code} · {o.project}</small><h2>{o.product}</h2></Link><span className={paso.area&&o.due&&o.due<r.today?'tarde97':''}>{o.due?'Entrega '+o.due.split('-').reverse().join('/'):'Sin fecha de entrega'}</span></div>
 <div className="ruta97"><Link to={'/produccion/'+o.id}>Materiales<b>{percent} % cubierto</b></Link>
 <Link to={pedidos.length?'/pedidos/'+pedidos[0].id:'/pedidos'}>Compras<b>{pedidos.length} {pedidos.length===1?'pedido':'pedidos'}</b></Link>
 <Link to={'/planta/'+o.id}>Planta<b>{finished} de {turns.length} {turns.length===1?'turno':'turnos'}</b></Link></div>
 {pedidos.map(p=><Link className="line90" key={p.id} to={'/pedidos/'+p.id}>{ref(p)} · {stages(p).join(' · ')} →</Link>)}
 <Link className="more90" to={"/traza?proyecto="+encodeURIComponent(clave98(o))}>Historial del proyecto →</Link>
 <div className="accion97"><div><small>{paso.area?areas97[paso.area]+' · '+(responsable||'Sin responsable'):'Orden finalizada'}</small><Link to={paso.to}>{paso.area?paso.titulo:'Ver orden'} →</Link></div>
 {admin&&paso.area&&<button className="light90" onClick={()=>A(editar===o.id?'':o.id)}>{editar===o.id?'Cancelar':'Asignar responsables'}</button>}</div>
 {editar===o.id&&admin?<form className="alta94" data-draft84="true" onSubmit={e=>guardar(e,o.id)}>
 {Object.entries(areas97).map(([k,t])=><label key={k}>{t}<select name={k} defaultValue={equipo.find(x=>x.area===k&&vigente(x))?.id||''}><option value="">Sin asignar</option>{usuarios.filter(u=>habilitado97(u,k,d)).map(u=><option key={u.id}>{u.id}</option>)}</select></label>)}
 <button className="go90" disabled={!usuarios.length}>Guardar responsables</button></form>:!!equipo.length&&<p>{equipo.map(x=>areas97[x.area]+' · '+(vigente(x)?x.id:'Reasignar')).join('  /  ')}</p>}
 </section>)}</main>
}
