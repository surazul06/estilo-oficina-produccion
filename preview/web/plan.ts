import {esUnidadEntera} from '../../src/domain/unidades'
import {normalizarTexto as norm} from '../../src/domain/texto'
const same=(a,b)=>norm(a||'')===norm(b||'')
export const round=n=>+n.toFixed(4)
export const held=(d,mid,c)=>round((d.reservas||[]).filter(x=>x.mid===mid&&same(x.color,c)&&!x.closed).reduce((a,r)=>a+r.qty,0))
export const variant=(m,c)=>m.stock.find(x=>same(x.color,c))
export function plan(d,m,c){
 const total=variant(m,c)?.cantidad??null,res=held(d,m.id,c),available=total==null?null:round(total-res)
 const min=m.minimo??(esUnidadEntera(m.unidadCompra)?3:0),goal=m.objetivo??min+1
 const inbox=round(d.orders.filter(o=>!o.cancelado).flatMap(o=>o.lineas).filter(l=>l.materialId===m.id&&same(l.color,c)).reduce((a,l)=>a+l.cantidad-l.compras.filter(k=>!k.anulada).flatMap(k=>k.recepciones.filter(r=>!r.anulada)).reduce((t,r)=>t+r.cantidad,0),0))
 const need=available!=null&&available<=min?Math.max(0,round(goal-available-inbox)):0
 return {total,res,available,min,goal,inbox,need}
}
export function minSet(m,min,goal){
 if(![min,goal].every(x=>Number.isFinite(x)&&x>=0&&(!esUnidadEntera(m.unidadCompra)||Number.isInteger(x)))||goal<=min)throw Error('El objetivo debe superar el mínimo y respetar la unidad de compra.')
 m.minimo=min;m.objetivo=goal
}
export function reserve(d,m,c,op,qty,pid){
 if(!op.trim()||!Number.isFinite(qty)||qty<=0||esUnidadEntera(m.unidadCompra)&&!Number.isInteger(qty))throw Error('Indica la orden y una cantidad válida.')
 if(qty>(plan(d,m,c).available??0))throw Error('No hay saldo libre suficiente.')
 if(pid){const p=d.pieces.find(x=>x.id===pid&&x.mid===m.id)
 if(!p||p.n<1||p.l/1000!==qty)throw Error('Revisa el largo disponible.');p.n--}
 ;(d.reservas??=[]).unshift({id:crypto.randomUUID(),mid:m.id,color:c,op:op.trim(),qty,pid,at:new Date().toISOString()})
}
export function closeReserve(d,id,consume,move){
 const r=d.reservas.find(x=>x.id===id);if(!r||r.closed)throw Error('La reserva ya se cerró.')
 const m=d.mats.find(x=>x.id===r.mid)
 r.closed=consume?'Entregada':'Liberada';r.end=new Date().toISOString()
 if(consume)move(d,m,r.color,round(variant(m,r.color).cantidad-r.qty),'Salida',r.op+' · Reserva')
 else if(r.pid)d.pieces.find(p=>p.id===r.pid).n++
}
export function toolState(d,t){
 const log=(d.gearLog||[]).filter(x=>x.tid===t.id),active=log.filter(x=>!x.end)
 const count=d.confirmed?.[t.id]??(t.review?null:t.count)
 return {count,log,active,free:count===null?0:count-active.reduce((n,x)=>n+x.qty,0)}
}
export function checkout(d,t,who,qty,kind,note){
 if(!who.trim()||qty<1||!Number.isInteger(qty)||qty>toolState(d,t).free)throw Error('Falta responsable o la cantidad supera las unidades disponibles.')
 ;(d.gearLog??=[]).unshift({id:crypto.randomUUID(),tid:t.id,who:who.trim(),qty,kind,note,at:new Date().toISOString()})
}
