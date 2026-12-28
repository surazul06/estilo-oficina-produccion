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
import {session} from './session81'
import {rol} from './sesion'
export const actor=()=>session?.id||rol
export const linear=m=>['tubo','perfil'].includes(m.tipo)&&m.unidadCompra==='m'
export function audit(d,m,kind,note,extra={}){
 const e={id:crypto.randomUUID(),at:new Date().toISOString(),by:actor(),mid:m.id,name:m.nombre,unit:m.unidadCompra,loc:m.ubicacion,kind,note,...extra}
 ;(d.events84??=[]).unshift(e)
 return e
}
const valid=(m,n)=>Number.isFinite(n)&&n>0&&round(n)===n&&(!esUnidadEntera(m.unidadCompra)||Number.isSafeInteger(n))
export function reserve(d,m,c,op,qty,pid,project=''){
 if(!op.trim()||!valid(m,qty))throw Error('Indica la orden y una cantidad válida.')
 if(qty>(plan(d,m,c).available??0))throw Error('No hay saldo libre suficiente.')
 if(linear(m)!==!!pid)throw Error('Reserva el largo de una pieza completa.')
 if(pid){const p=d.pieces.find(x=>x.id===pid&&x.mid===m.id)
 if(!p||p.n<1||p.l/1000!==qty||!same(p.color,c))throw Error('Revisa el largo disponible.')
 p.n--}
 const r={id:crypto.randomUUID(),mid:m.id,color:c,op:op.trim(),project:project.trim(),qty,initial:qty,pid,at:new Date().toISOString(),by:actor(),delivered:0,returned:0}
 ;(d.reservas??=[]).unshift(r)
 reservationEvent(d,m,r,'Reserva',qty)
 return r
}
function reservationEvent(d,m,r,kind,amount){
 const n=variant(m,r.color)?.cantidad
 audit(d,m,kind,r.op,{rid:r.id,op:r.op,project:r.project,color:r.color,before:n,after:n,amount,locked:held(d,m.id,r.color)})
}
export function dispatch(d,id,kind,n,who,move){
 const r=d.reservas?.find(x=>x.id===id)
 if(!r||!['Entregar','Liberar','Devolver'].includes(kind))throw Error('Revisa la reserva.')
 const m=d.mats.find(x=>x.id===r.mid),s=m&&variant(m,r.color)
 const returning=kind==='Devolver',release=kind==='Liberar'
 const max=returning?round((r.delivered||0)-(r.returned||0)):r.closed?0:r.qty
 if(!s||!valid(m,n)||n>max||!who.trim())throw Error('Revisa el saldo, la cantidad y el responsable o motivo.')
 const p=r.pid&&d.pieces.find(x=>x.id===r.pid&&x.mid===r.mid)
 if(linear(m)&&(!p||p.l/1000!==n||n!==max))throw Error('La pieza debe estar completa y conservar el largo reservado.')
 const old={...r}
 if(r.initial==null)r.legacy=true
 if(returning)r.returned=round((r.returned||0)+n)
 else{
  r.initial??=r.qty
  r.qty=round(r.qty-n)
  if(!release)r.delivered=round((r.delivered||0)+n)
  if(!r.qty){r.closed=release?'Liberada':'Entregada';r.end=new Date().toISOString();r.closedBy=actor()}
 }
 try{
  if(release)reservationEvent(d,m,r,'Liberación',n)
  else{
   const x=move(d,m,r.color,round(s.cantidad+(returning?n:-n)),returning?'Devolución':'Salida',r.op+' · '+who.trim())
   Object.assign(x,{project:r.project,op:r.op,rid:r.id,amount:n})
  }
  if(release)d.events84[0].note=who.trim()
  if(p&&(release||returning))p.n++
 }catch(e){d.reservas[d.reservas.indexOf(r)]=old;throw e}
}
export function toolState(d,t){
 const log=(d.gearLog||[]).filter(x=>x.tid===t.id),active=log.filter(x=>!x.end)
 const count=d.confirmed?.[t.id]??(t.review?null:t.count)
 return {count,log,active,free:count===null?0:count-active.reduce((n,x)=>n+x.qty,0)}
}
export function checkout(d,t,who,qty,kind,note,due=''){
 if(!who.trim()||qty<1||!Number.isInteger(qty)||qty>toolState(d,t).free)throw Error('Falta responsable o la cantidad supera las unidades disponibles.')
 ;(d.gearLog??=[]).unshift({id:crypto.randomUUID(),tid:t.id,by:actor(),who:who.trim(),qty,kind,note,due,at:new Date().toISOString()})
}
