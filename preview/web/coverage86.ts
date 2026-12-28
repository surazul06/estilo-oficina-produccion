import {normalizarTexto as norm} from '../../src/domain/texto'
import {actor,linear,plan,reserve,round} from './plan'
import {cut} from './lotes'
import {validateQty} from './purchasing85'

const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const same=(x,y)=>norm(x||'')===norm(y||'')
const fits=(length,cut,kerf)=>Math.floor((length+kerf)/(cut+kerf))
export const linked=(o,x)=>x.productionId?x.productionId===o.id:same(o.code,x.op)
export function createOP(d,input){
 const code=input.code.trim(),project=input.project.trim(),product=input.product.trim()
 check(code&&project&&product&&input.lines.length,'Completa la orden y agrega al menos un material.')
 check(!d.production86?.some(o=>same(o.code,code)),'La orden ya existe.')
 const seen=new Set()
 const lines=input.lines.map(l=>{
  const m=d.mats.find(x=>x.id===l.mid)
  check(m&&m.stock.some(s=>same(s.color,l.color)),'Revisa el material y color.')
  const key=JSON.stringify([m.id,norm(l.color||'')])
  check(!seen.has(key),'Agrupa cada material y color en una línea.')
  seen.add(key)
  validateQty(linear(m)?'pieza':m.unidadCompra,l.qty)
  if(linear(m)){
   check(Number.isInteger(l.length)&&l.length>0&&l.length<=(m.standard||30000)&&l.qty<=500,'Revisa el largo y la cantidad de cortes (hasta 500).')
   check(Number.isInteger(l.kerf)&&l.kerf>=0&&l.kerf<=50,'Revisa el espesor del corte.')
  }
  const board=m.tipo==='melamina'&&(l.length||l.width)
  if(board)check([l.length,l.width].every(v=>Number.isInteger(v)&&v>0),'Indica ambas dimensiones del retazo o deja las dos vacías.')
  return {offcut:board?{l:l.length,w:l.width}:null,mid:m.id,color:l.color||null,qty:l.qty,unit:m.unidadCompra,length:linear(m)?l.length:null,kerf:linear(m)?l.kerf:null}
 })
 const o={id:crypto.randomUUID(),code,project,product,lines,by:actor(),at:new Date().toISOString(),due:input.due||''}
 if(input.lote104!=null){
  const cantidad=Number(input.lote104)
  check(Number.isInteger(cantidad)&&cantidad>0&&cantidad<=1000000,'Indica las unidades del lote.')
  Object.assign(o,{lote104:{cantidad,by:o.by,at:o.at}})
 }
 if(input.projectId94){
  check(d.projects94?.some(x=>x.id===input.projectId94&&x.nombre===project),'El proyecto cambió. Vuelve a seleccionarlo.')
  Object.assign(o,{projectId94:input.projectId94})
 }
 ;(d.production86??=[]).unshift(o)
 return o
}
export function coverage(d,o,simulation=false){
 const orders=simulation?[]:d.orders.filter(x=>linked(o,x))
 const reservations=simulation?[]:(d.reservas||[]).filter(x=>linked(o,x))
 const rows=o.lines.map(l=>{
  const m=d.mats.find(x=>x.id===l.mid)
  const {available,inbox}=plan(d,m,l.color)
  const match=x=>same(x.color,l.color)
  const incoming=round(orders.filter(x=>!x.cancelado).flatMap(x=>x.lineas).filter(x=>x.materialId===l.mid&&match(x)).reduce((s,x)=>s+x.cantidad-x.recibido,0))
  const bars=linear(m)
  let locked=0,delivered=0
  for(const r of reservations.filter(x=>x.mid===l.mid&&match(x))){
   const capacity=bars?fits(Math.round((r.initial??r.qty)*1000),l.length,l.kerf):0
   if(!r.closed)locked+=bars?capacity:r.qty
   const net=(r.delivered||0)-(r.returned||0)
   delivered+=bars?(net>0?capacity:0):net
  }
  locked=round(locked);delivered=round(delivered)
  const need=Math.max(0,round(l.qty-locked-delivered))
  const free=Math.max(0,available||0)
  let left=need,meters=0
  const picks=[]
  const pieces=d.pieces.filter(p=>p.mid===l.mid&&match(p)&&p.n>0).sort((a,b)=>a.l-b.l)
  if(bars){
   for(const p of pieces){
    const capacity=fits(p.l,l.length,l.kerf)
    if(!capacity)continue
    const n=Math.min(p.n,Math.ceil(left/capacity),Math.floor((Math.round(free*1000)-meters)/p.l))
    if(n<=0)continue
    const cuts=Math.min(left,n*capacity)
    picks.push({pid:p.id,n,length:p.l,cuts})
    left-=cuts;meters+=p.l*n
   }
  }else left=round(need-Math.min(need,free))
  const take=round(need-left)
  const buy=bars?(m.standard?Math.ceil(left/fits(m.standard,l.length,l.kerf))*m.standard:left*l.length)/1000:left
  const blocked=m.unidadCompra!==l.unit?'Unidad modificada':need&&available==null?'Verificar conteo':need&&bars&&d.pendingLengths.some(x=>x.mid===m.id)?'Revisar largos':left&&bars&&Math.round(free*1000)>pieces.reduce((n,p)=>n+p.l*p.n,0)?'Desglosar metros libres':''
  // A pending length in metres cannot guarantee a particular cut until received.
  const request=blocked||bars&&incoming>0?0:Math.max(0,round(buy-incoming))
  const scraps=l.offcut?pieces.filter(p=>cut(p,l.offcut.l,l.offcut.w,3)):pieces
  return {scraps,m,l,locked,delivered,available,take,picks,incoming,other:Math.max(0,round(inbox-incoming)),request,blocked,need,left,pieces}
 })
 const delivered=rows.every(r=>r.delivered>=r.l.qty)
 const percent=Math.floor(100*rows.reduce((n,r)=>n+1-r.need/r.l.qty,0)/rows.length+1e-8)
 const state=o.closed?'Cerrada':delivered?'Entregada':rows.some(r=>r.blocked)?'Revisar':rows.some(r=>r.request)?'Faltantes':rows.some(r=>r.left)?'En compra':rows.some(r=>r.take)?'Por reservar':'Reservada'
 return {percent,rows,state,orders,reservations,delivered}
}
export function prepare(d,o,action){
 check(o,'Orden no disponible.')
 if(action==='reopen'&&o.closed){
  ;(o.history??=[]).push({...o.closed,reopenedBy:actor(),reopenedAt:new Date().toISOString()})
  delete o.closed
  return
 }
 check(!o.closed,'Orden cerrada.')
 const {rows,orders,delivered,reservations}=coverage(d,o)
 if(action==='close'){
  check(delivered&&reservations.every(x=>x.closed)&&orders.every(p=>p.cancelado||p.lineas.every(x=>x.recibido>=x.cantidad-1e-8)),'Completa las entregas y resuelve las solicitudes y reservas abiertas.')
  o.closed={by:actor(),at:new Date().toISOString()}
 }else if(action==='reserve'){
  const valid=rows.filter(r=>!r.blocked&&r.take>0)
  check(valid.length,'Sin saldo nuevo para reservar.')
  for(const {m,l,take,picks} of valid){
   const add=(qty,pid)=>{const r=reserve(d,m,l.color,o.code,qty,pid,o.project);r.productionId=o.id}
   if(linear(m)){for(const p of picks)for(let i=0;i<p.n;i++)add(p.length/1000,p.pid)}
   else add(take,null)
  }
 }else if(action==='purchase'){
  const lines=rows.filter(r=>r.request>0)
  check(lines.length,'No hay faltantes nuevos.')
  const note=lines.filter(r=>linear(r.m)).map(r=>r.m.nombre+' '+(r.l.color||'')+' · '+r.left+' × '+r.l.length+' mm · corte '+r.l.kerf+' mm').join(' / ')
  return {productionId:o.id,op:o.code,project:o.project,nota:[o.product,note].filter(Boolean).join(' · '),lineas:lines.map(r=>({materialId:r.m.id,color:r.l.color,cantidad:r.request}))}
 }else throw Error('Acción desconocida')
}
