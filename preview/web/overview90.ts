import {cruces95} from './cruces95'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {plan,linear} from './plan'
import {review} from './reviewQueue'
import {coverage} from './coverage86'
import {stages} from './purchasing85'
import {replay,lima,flags,loads} from '../server/plant89.mjs'
const same=(a,b)=>norm(a||'')===norm(b||'')
export function inspect(d,now=lima()){
 const today=now.slice(0,10),excel=review(d),issues=[]
 const issue=(group,label,message,to)=>issues.push({group,label,message,to})
 for(const x of cruces95(d))issue('Movimientos',x.nombre,[x.color,x.primero?'Saldo actual':'Saldo intermedio',x.esperado??'sin dato','· Movimiento',x.registrado??'sin dato'].join(' '),'/almacen/'+x.mid)
 for(const [i,x] of (d.review94||[]).entries())if(!d.resolved94?.[i])issue('Conciliación',x.nombre,'Equipo '+(x.actual??'sin conteo')+' · piloto '+x.piloto+' · '+(x.color||'sin color'),'/almacen/'+x.mid)
 for(const m of d.mats){
  const to='/almacen/'+m.id
  if(!m.stock.length)issue('Inventario',m.nombre,'Sin conteo',to)
  for(const s of m.stock){
   const pp=plan(d,m,s.color),label=[m.nombre,s.color].filter(Boolean).join(' · ')
   if(pp.available<0)issue('Inventario',label,'Reservas por encima del saldo',to)
   if(linear(m)){
    const mm=d.pieces.filter(p=>p.mid===m.id&&same(p.color,s.color)).reduce((n,p)=>n+p.l*p.n,0)
    if(Math.abs(mm-pp.available*1000)>.1)issue('Inventario',label,'Metros libres y piezas no coinciden','/almacen/retazos/'+m.id)
   }
  }
 }
 for(const r of d.reservas||[])if(!r.closed&&!d.mats.some(m=>m.id===r.mid&&m.stock.some(s=>same(s.color,r.color))))issue('Inventario',r.op,'Reserva sin variante activa','/almacen/movimientos/reservas')
 const ops=d.production86||[],products=d.products87||[]
 for(const p of products){
  const v=p.versions.at(-1)
  if(!v)continue
  for(const l of v.lines)if(!d.mats.some(m=>m.id===l.mid&&m.unidadCompra===l.unit&&m.tipo===l.type&&m.stock.some(s=>same(s.color,l.color))))issue('Productos',p.sku,'Revisar material · '+l.label,'/productos/'+p.id)
 }
 for(const p of d.orders.filter(x=>!x.cancelado)){
  for(const l of p.lineas){
   if(l.recibido>l.comprado+1e-8||l.comprado>l.cantidad+1e-8)issue('Compras',l.material,'Pedido, compra y recepción no cuadran','/pedidos/'+p.id)
   for(const k of l.compras)if(!k.anulada&&k.pagado>k.total+0.01)issue('Compras',l.material,'Pagos por encima del total','/pedidos/'+p.id)
  }
 }
 const state=replay(d),tasks=state.tasks.filter(t=>t.state!=='Anulada')
 const jobs=ops.map(o=>{
  const c=coverage(d,o),turns=tasks.filter(t=>t.op===o.id),finished=turns.filter(t=>t.state==='Terminada').length
  if(o.closed&&!c.delivered)issue('Producción',o.code,'Preparación cerrada con entregas pendientes','/produccion/'+o.id)
  if(o.bom87&&!products.some(p=>p.id===o.bom87.productId&&p.versions.some(v=>v.rev===o.bom87.rev)))issue('Producción',o.code,'Revisión de producto no localizada','/produccion/'+o.id)
  return {o,rows:c.rows,percent:c.percent,turns,finished,done:turns.length>0&&finished===turns.length,short:c.rows.some(r=>r.request||r.blocked)}
 })
 const active=jobs.filter(j=>!j.done||!j.o.closed).sort((a,b)=>(a.o.due||'9999').localeCompare(b.o.due||'9999'))
 const open=tasks.filter(t=>t.state!=='Terminada'),alerts=open.filter(t=>flags(t,ops.find(o=>o.id===t.op),now).length)
 const stagesFor=s=>d.orders.filter(p=>stages(p).includes(s)).length
 return {excel,issues,active,jobs,today,loads:loads(state,today),running:open.filter(x=>x.state==='En curso'),alerts,agenda:tasks.filter(t=>t.date===today).sort((a,b)=>a.start-b.start),awaiting:stagesFor('Por aprobar'),incoming:stagesFor('Por recibir'),quotes:stagesFor('Por cotizar'),overdue:active.filter(x=>!x.done&&x.o.due&&x.o.due<today)}
}
