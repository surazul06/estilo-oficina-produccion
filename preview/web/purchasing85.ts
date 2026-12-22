import {normalizarTexto as norm} from '../../src/domain/texto'
import {esUnidadEntera} from '../../src/domain/unidades'
import {validarCompra,validarRecepcion} from '../../src/domain/pedidos'
import {actor,held,linear,round,variant,plan} from './plan'
import {move} from './inventory'

const id=()=>crypto.randomUUID()
const now=()=>new Date().toISOString()
const requireValue=(ok,message)=>{if(!ok)throw Error(message)}
export const ref=(x,prefix='SOL')=>prefix+'-'+x.id.slice(0,8).toUpperCase()
export const pending=l=>(l.proposals||[]).find(x=>!x.status)
export const remaining=l=>round(l.cantidad-l.comprado)
export const due=k=>round(k.cantidad-k.recibido)
export const stages=p=>{
 if(p.cancelado)return ['Anulado']
 const values=[]
 if(p.lineas.some(l=>remaining(l)>0&&!pending(l)))values.push('Por cotizar')
 if(p.lineas.some(pending))values.push('Por aprobar')
 if(p.lineas.some(l=>l.comprado>l.recibido+1e-9))values.push('Por recibir')
 return values.length?values:['Recibido']
}
export const shortages=d=>d.mats.flatMap(m=>m.stock.map(s=>({m,color:s.color,...plan(d,m,s.color)}))).filter(r=>r.need>0&&!d.pendingLengths.some(p=>p.mid===r.m.id))
export function validateQty(unit,n){
 requireValue(Number.isFinite(n)&&n>0&&round(n)===n&&(!esUnidadEntera(unit)||Number.isSafeInteger(n)),'Revisa la cantidad en '+unit+'.')
}
export function quote(l,input){
 const {precioUnitario,cantidadDisponible,plazoDias,incluyeIgv,referencia}=input
 const proveedor=input.proveedor.nombre.trim()
 requireValue(proveedor&&Number.isFinite(precioUnitario)&&precioUnitario>=0,'Revisa el proveedor y el precio.')
 if(cantidadDisponible!=null)validateQty(l.unidad,cantidadDisponible)
 requireValue(plazoDias==null||Number.isSafeInteger(plazoDias)&&plazoDias>=0&&plazoDias<=3650,'Revisa el plazo.')
 l.cotizaciones.push({id:id(),proveedor,precioUnitario,cantidadDisponible:cantidadDisponible??null,plazoDias:plazoDias??null,incluyeIgv:!!incluyeIgv,referencia,fecha:now(),by:actor()})
}
export const capacity=(l,q)=>round(Math.min(remaining(l),q.cantidadDisponible==null?Infinity:q.cantidadDisponible-l.compras.filter(k=>!k.anulada&&k.quoteId===q.id).reduce((s,k)=>s+k.cantidad,0)))
export function propose(l,input){
 const q=l.cotizaciones.find(x=>x.id===input.quoteId)
 requireValue(q&&!pending(l),'Revisa la cotización o la propuesta pendiente.')
 validateQty(l.unidad,input.cantidad)
 requireValue(input.cantidad<=capacity(l,q),'La cantidad supera el saldo de la cotización o del pedido.')
 ;(l.proposals??=[]).unshift({id:id(),quoteId:q.id,proveedor:q.proveedor,precioUnitario:q.precioUnitario,incluyeIgv:q.incluyeIgv,cantidad:input.cantidad,at:now(),by:actor()})
}
export function decideOrder(l,input){
 const r=pending(l)
 requireValue(r&&r.id===input.proposalId,'La propuesta ya cambió.')
 if(input.approve){
  const q=l.cotizaciones.find(x=>x.id===r.quoteId)
  requireValue(q&&q.proveedor===r.proveedor&&q.precioUnitario===r.precioUnitario&&q.incluyeIgv===r.incluyeIgv&&r.cantidad<=capacity(l,q),'Revisa la oferta antes de aprobar.')
  validarCompra(l.cantidad,l.comprado,r.cantidad)
  validateQty(l.unidad,r.cantidad)
  const k={id:id(),proposalId:r.id,quoteId:q.id,proveedor:q.proveedor,proveedorId:norm(q.proveedor),cantidad:r.cantidad,precioUnitario:q.precioUnitario,incluyeIgv:q.incluyeIgv,fecha:now(),by:actor(),plazoDias:q.plazoDias,pagos:[],recepciones:[]}
  l.compras.push(k)
  r.orderId=k.id
 }else requireValue(input.reason?.trim(),'Indica el motivo de rechazo.')
 Object.assign(r,{status:input.approve?'Aprobada':'Rechazada',decidedBy:actor(),decidedAt:now(),reason:input.reason?.trim()})
}
export function receive(d,order,l,k,input){
 const v=d.mats.find(x=>x.id===l.materialId),n=input.cantidad
 requireValue(!order.cancelado&&!k.anulada,'La orden está anulada.')
 validateQty(l.unidad,n)
 validarRecepcion(k.cantidad,k.recibido,n)
 const receipt={id:id(),fecha:now(),cantidad:n,by:actor(),guia:input.guia?.trim()}
 if(receipt.guia)requireValue(!k.recepciones.some(r=>!r.anulada&&norm(r.guia||'')===norm(receipt.guia)),'La guía ya se registró para esta orden.')
 if(linear(v)){
  const {length,pieces}=input
  requireValue(Number.isSafeInteger(length)&&length>0&&length<=(v.standard||30000)&&Number.isSafeInteger(pieces)&&pieces>0&&pieces*length===Math.round(n*1000)&&round(n*1000)===pieces*length,'El largo y las piezas deben coincidir con los metros recibidos.')
  receipt.pieceId=id()
  Object.assign(receipt,{length,pieces})
  d.pieces.push({id:receipt.pieceId,mid:v.id,l:length,n:pieces,w:0,color:l.color,full:length===v.standard,source:ref(k,'OC')+' · '+k.proveedor})
 }
 const after=round((variant(v,l.color)?.cantidad||0)+n)
 const row=move(d,v,l.color,after,'Recepción',[k.proveedor,ref(k,'OC'),receipt.guia].filter(Boolean).join(' · '))
 Object.assign(row,{orderId:order.id,project:order.proyecto,op:order.op,batch:k.id,receiptId:receipt.id})
 k.recepciones.push(receipt)
}
export function reverseReceipt(d,order,l,k,r){
 requireValue(!r.anulada&&!k.anulada,'Esta recepción está anulada.')
 const v=d.mats.find(x=>x.id===l.materialId),after=round((variant(v,l.color)?.cantidad||0)-r.cantidad)
 if(linear(v)){
  const piece=d.pieces.find(x=>x.id===r.pieceId)
  if(r.pieceId)requireValue(piece&&piece.n===r.pieces&&piece.l===r.length,'Las piezas cambiaron o están reservadas. Revisa el desglose.')
  const assigned=d.pieces.filter(x=>x.mid===v.id&&x.id!==r.pieceId&&norm(x.color||'')===norm(l.color||'')).reduce((s,x)=>s+x.n*x.l,0)/1000
  requireValue(after>=round(held(d,v.id,l.color)+assigned),'El saldo está asignado a piezas o reservas.')
 }
 const row=move(d,v,l.color,after,'Anulación',k.proveedor+' · '+ref(k,'OC'))
 if(r.pieceId)d.pieces=d.pieces.filter(x=>x.id!==r.pieceId)
 Object.assign(row,{orderId:order.id,project:order.proyecto,op:order.op,batch:k.id,receiptId:r.id})
 Object.assign(r,{anulada:true,voidBy:actor(),voidAt:now()})
}
