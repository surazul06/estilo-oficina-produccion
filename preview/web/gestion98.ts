import {lima,end} from '../server/plant89.mjs'
import {linked} from './coverage86'
import {plan,round} from './plan'
const suma=(xs,fn)=>Math.round(xs.reduce((n,x)=>n+fn(x),0)*100)/100
const dia=s=>s?.length===10?s:lima(Date.parse(s)).slice(0,10)
export const clave98=o=>o.projectId94?'p:'+o.projectId94:'o:'+o.id
export const pertenece=(p,jobs,key)=>!key||jobs.some(j=>linked(j.o,p))||(!p.productionId&&!p.op&&key==='p:'+p.proyectoId)
export function resumen98(d,all,key){
 const jobs=all.filter(j=>!key||clave98(j.o)===key)
 const pedidos=d.orders.filter(p=>pertenece(p,jobs,key))
 const ks=pedidos.filter(p=>!p.cancelado).flatMap(p=>p.lineas.flatMap(l=>l.compras.filter(k=>!k.anulada)))
 const costos=jobs.filter(j=>j.cost?.total!=null),pares=costos.filter(j=>j.cost.base?.total!=null)
 return {jobs,pedidos,compras:suma(ks,k=>k.total),saldo:suma(ks,k=>Math.max(0,k.total-k.pagado)),
 real:costos.length?suma(costos,j=>j.cost.total):null,conCosto:costos.length,pares:pares.length,
 desvio:pares.length?suma(pares,j=>j.cost.total-j.cost.base.total):null}
}
export function avisos98(d,jobs,now=lima(),key=''){
 const hoy=now.slice(0,10),out=[]
 function add(tipo,titulo,detalle,to,j,area){
  const persona=d.asignaciones97?.find(x=>x.op===j?.o.id&&x.area===area&&!d.disabled91?.includes(x.id))?.id
  out.push({tipo,titulo,detalle,to,persona,j,area})
 }
 for(const j of jobs){
  const {o}=j
  if(j.done&&o.closed)continue
  const url='/produccion/'+o.id
  if(o.due&&o.due<hoy)add('Retrasos','Entrega vencida','Compromiso '+o.due.split('-').reverse().join('/'),url,j,o.closed?'planta':'almacen')
  for(const t of j.turns.filter(t=>!['Terminada','Anulada'].includes(t.state))){
   const to='/planta/'+o.id+'?tarea='+t.id
   if(t.state==='Bloqueada')add('Bloqueos',t.station,t.reason||'Turno bloqueado',to,j,'planta')
   else if(end(t)<now||t.state==='Programada'&&t.date+'T'+String(Math.floor(t.start/60)).padStart(2,'0')+':'+String(t.start%60).padStart(2,'0')<now)
    add('Retrasos',end(t)<now?'Turno vencido':'Inicio pendiente',t.station+' · '+t.worker,to,j,'planta')
  }
  for(const x of j.rows){
   const nombre=[x.m.nombre,x.l.color].filter(Boolean).join(' · ')
   if(x.blocked)add('Revisar',nombre,x.blocked,url,j,'almacen')
   else if(x.request>0)add('Faltantes',nombre,'Solicitar '+x.request+' '+(x.l.unit==='unidad'?'ud.':x.l.unit),url,j,'almacen')
   if(x.left>0&&x.incoming>0)add('En compra',nombre,'Pendiente de ingreso · '+x.incoming+' '+x.l.unit,url,j,'compras')
  }
 }
 for(const p of d.orders.filter(p=>!p.cancelado&&pertenece(p,jobs,key))){
  const j=jobs.find(j=>linked(j.o,p))
  for(const l of p.lineas)for(const k of l.compras){
   if(k.anulada||k.plazoDias==null||!k.fecha||k.recibido>=k.cantidad)continue
   const vence=new Date(Date.parse(dia(k.fecha)) + k.plazoDias*86400000).toISOString().slice(0,10)
   if(vence<hoy)add('Retrasos','Proveedor · '+k.proveedor,l.material+' · faltan '+round(k.cantidad-k.recibido)+' '+(l.unidad==='unidad'?'ud.':l.unidad)+' desde '+vence,'/pedidos/'+p.id,j,'compras')
  }
 }
 if(!key)for(const m of d.mats||[])for(const s of m.stock){
  const r=plan(d,m,s.color)
  if(r.need>0)add('Reposición',[m.nombre,s.color].filter(Boolean).join(' · '),'Libre '+r.available+' '+(m.unidadCompra==='unidad'?'ud.':m.unidadCompra)+' · reponer '+r.need+' '+(m.unidadCompra==='unidad'?'ud.':m.unidadCompra),'/almacen/'+m.id,null,'almacen')
 }
 const prioridad=['Bloqueos','Retrasos','Faltantes','Revisar','En compra','Reposición']
 return out.sort((a,b)=>prioridad.indexOf(a.tipo)-prioridad.indexOf(b.tipo))
}
export function historia98(d,jobs,admin,key=''){
 const h=[]
 function add(at,titulo,detalle,to,by){
  if(at)h.push({at,titulo,detalle,to,by})
 }
 for(const j of jobs){
  const o=j.o,url='/produccion/'+o.id
  add(o.at,'Orden '+o.code,o.product,url,o.by)
  if(o.bom87){
   const b=o.bom87,p=d.products87?.find(x=>x.id===b.productId),v=p?.versions.find(x=>x.rev===b.rev)
   if(v)add(v.published||v.at,'Ficha · '+p.sku+' · Rev. '+v.rev,o.code+' · '+v.lines.length+' materiales','/productos/'+p.id,v.approvedBy||v.by)
  }
  for(const r of d.reservas||[])if(linked(o,r)){
   add(r.at,'Reserva · '+o.code,(d.mats.find(m=>m.id===r.mid)?.nombre||'Material')+' · '+(r.initial??r.qty),url,r.by)
  }
  for(const e of d.events84||[])if(e.kind==='Liberación'&&linked(o,e))add(e.at,'Liberación · '+o.code,[e.name,e.amount,e.note].filter(Boolean).join(' · '),url,e.by)
  for(const x of d.moves||[])if(linked(o,x)&&!x.receiptId)add(x.at,x.kind+' · '+o.code,[x.name,x.color,x.amount].filter(v=>v!=null).join(' · '),url,x.by)
  const nombres={plan:'Programación',edit:'Reprogramación',cancel:'Turno anulado',start:'Inicio',block:'Bloqueo',resume:'Reanudación',log:'Parte',cost:'Costeo'}
  for(const e of d.plant89||[])if(e.op===o.id&&(admin||e.kind!=='cost')){
   const t=j.turns.find(t=>t.id===(e.task||e.id))
   add(e.at,nombres[e.kind]+' · '+o.code,[t?.station,e.note,e.kind==='log'?e.units+' unidades · '+e.minutes+' min':''].filter(Boolean).join(' · '),'/planta/'+o.id,e.by)
  }
 }
 for(const p of d.orders.filter(p=>pertenece(p,jobs,key))){
  const to='/pedidos/'+p.id
  add(p.creadoEn,p.cancelado?'Pedido anulado':'Pedido de compra',p.op||p.proyecto,to,p.solicitante)
  for(const l of p.lineas)for(const k of l.compras){
   add(k.fecha,k.anulada?'Compra anulada':'Compra · '+k.proveedor,l.material,to,k.by)
   for(const r of k.recepciones)add(r.fecha,r.anulada?'Recepción anulada':'Recepción · '+r.cantidad+' '+(l.unidad||''),l.material,to,r.by)
   if(admin)for(const pago of k.pagos||[])add(pago.fecha,'Pago · S/ '+pago.monto,k.proveedor,to,pago.by)
  }
 }
 return h.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
}
