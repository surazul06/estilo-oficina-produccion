import {normalizarTexto as norm} from '../../src/domain/texto'
import {esUnidadEntera} from '../../src/domain/unidades'
import {linear,held,round,variant} from './plan'
import {move,day} from './inventory'
export function countRows(d){
 return d.mats.filter(m=>!linear(m)).flatMap(m=>(m.stock.length?m.stock:[{color:null,cantidad:null}]).map((s,i)=>({
  id:m.id+'-'+i,mid:m.id,name:m.nombre,loc:m.ubicacion||'',unit:m.unidadCompra,color:s.color,n:s.cantidad,stamp:s.actualizadoEn,locked:held(d,m.id,s.color)
 })))
}
export function checkCounts(d,rows){
 if(!rows.length)throw Error('Completa al menos un conteo.')
 const seen=new Set()
 for(const r of rows){
  const m=d.mats.find(x=>x.id===r.mid),s=m&&variant(m,r.color)
  const k=JSON.stringify([r.mid,norm(r.color||'')])
  if(!m||linear(m)||seen.has(k)||m.unidadCompra!==r.unit||(m.ubicacion||'')!==r.loc||(!s&&m.stock.length)||(s?.cantidad??null)!==r.n||s?.actualizadoEn!==r.stamp||held(d,m.id,r.color)!==r.locked)throw Error('Cambió la ficha de '+r.name+'. Repite el conteo.')
  seen.add(k)
  if(!Number.isFinite(r.value)||r.value<0||r.value!==round(r.value)||esUnidadEntera(r.unit)&&!Number.isSafeInteger(r.value))throw Error('Cantidad inválida para '+r.name)
  if(r.value<r.locked)throw Error(r.name+' tiene '+r.locked+' en reserva. Revisa la orden antes de conciliar.')
 }
}
export function reconcileCount(d,rows,note){
 checkCounts(d,rows)
 if(!note.trim())throw Error('Indica la referencia del conteo.')
 const batch=crypto.randomUUID()
 for(const r of rows)move(d,d.mats.find(x=>x.id===r.mid),r.color,r.value,'Inventario físico',note.trim(),undefined,batch)
}
export function ledger(d){
 const units=new Map(d.mats.map(x=>[x.id,x.unidadCompra]))
 const prior=(d.reservas||[]).filter(r=>r.initial==null||r.legacy).map(r=>({id:r.id,mid:r.mid,name:d.mats.find(x=>x.id===r.mid)?.nombre,at:r.at,by:r.by,kind:'Reserva anterior',op:r.op,note:r.closed||'Activa',color:r.color,amount:r.initial??r.qty}))
 return [...(d.moves||[]),...(d.events84||[]),...prior].map(x=>({...x,unit:x.unit||units.get(x.mid),delta:x.after==null||x.before==null?null:round(x.after-x.before)})).sort((a,b)=>b.at.localeCompare(a.at))
}
export function filterRows(rows,{mid='',q='',kind='',start='',end='',project='',color=''}){
 return rows.filter(x=>(!mid||x.mid===mid)&&(!color||x.color===color)&&(!kind||x.kind===kind)&&(!project||x.project===project)&&(!start||day(x.at)>=start)&&(!end||day(x.at)<=end)&&norm([x.name,x.color,x.note,x.by,x.op,x.project,x.loc,x.batch,x.id,x.rid].join(' ')).includes(norm(q)))
}
export const localTime=at=>new Date(at).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
export function exportCSV(rows){
 const cols=['Registro','Fecha Lima','Material','Color','Unidad','Tipo','Antes','Entrada','Salida','Ajuste','Saldo','Reservado','Cantidad de operación','Proyecto','OP','Nota','Ubicación','Usuario','Lote','Reserva','Corte','Pedido']
 const cell=x=>{
  const s=String(x??'').replace(/[\r\n\t]/g,' ')
  return '"'+(typeof x==='string'&&/^\s*[=+@\-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 }
 return '\ufeff'+[cols,...rows.map(x=>[x.id,localTime(x.at),x.name,x.color,x.unit,x.kind,x.before,flow(x)==='Entrada'?x.delta??x.after:null,flow(x)==='Salida'?-x.delta:null,flow(x)==='Ajuste'?x.delta:null,x.after,x.locked,x.amount,x.project,x.op,x.note,x.loc,x.by,x.batch,x.rid,x.cut,x.orderId])].map(row=>row.map(cell).join(';')).join('\r\n')
}
import {audit,actor} from './plan'
import {logChange} from './quality83'
export function relocate(d,m,to){
 if(m.ubicacion===to)return
 const text=(m.ubicacion||'Sin asignar')+' → '+(to||'Sin asignar')
 logChange(d,m,'Ubicación · '+text,actor())
 m.ubicacion=to
 for(const s of m.stock.length?m.stock:[{cantidad:null,color:null}])audit(d,m,'Traslado',text,{before:s.cantidad,after:s.cantidad,color:s.color,locked:held(d,m.id,s.color)})
}
export function flow(x){
 if(x.after==null)return x.kind==='Reversión'?'Ajuste':'Sin cambio'
 if(x.before==null&&x.kind!=='Recepción'&&x.kind!=='Piezas')return 'Inicial'
 if(['Entrada','Devolución','Recepción'].includes(x.kind))return 'Entrada'
 if(['Salida','Anulación'].includes(x.kind))return 'Salida'
 if(x.kind==='Piezas'&&(x.delta||x.before==null))return (x.delta??x.after)>0?'Entrada':'Salida'
 return x.delta?'Ajuste':'Sin cambio'
}
