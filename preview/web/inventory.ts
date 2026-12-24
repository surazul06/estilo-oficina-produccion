import {normalizarTexto as norm} from '../../src/domain/texto'
import {esUnidadEntera} from '../../src/domain/unidades'
import {identity,unitKey} from './quality83'
import {held} from './plan'
import {rol} from './sesion'
import {session} from './session81'
export const day=iso=>new Date(new Date(iso).getTime()-18000000).toISOString().slice(0,10)
const today=()=>day(Date.now())
const normal=x=>norm(x||'')
const key=f=>JSON.stringify([identity(f.material),normal(f.color)])
export function move(d,m,color,n,kind,note='',cut=today(),batch=null){
 const index=m.stock.findIndex(s=>normal(s.color)==normal(color)),prev=m.stock[index]
 if(n!=null&&(!Number.isFinite(n)||n<0||esUnidadEntera(m.unidadCompra)&&!Number.isInteger(n)))throw Error('Cantidad inválida para '+m.unidadCompra)
 const locked=held(d,m.id,color)
 if((n??0)+1e-8<locked)throw Error('Hay '+locked+' reservados. Libera la reserva antes de reducir el saldo.')
 let stamp=new Date().toISOString(),row={id:crypto.randomUUID(),at:stamp,by:session?.id||rol,kind,note,mid:m.id,name:m.nombre,loc:m.ubicacion,unit:m.unidadCompra,locked,color,prev:prev||null,before:prev?.cantidad??null,after:n,cut,batch}
 if(n===null){if(prev)m.stock.splice(index,1)}
 else{let next={cantidad:n,color:color||null,actualizadoEn:cut===today()?stamp:cut?cut+'T17:00:00Z':prev?.actualizadoEn||stamp};if(prev)m.stock[index]=next;else m.stock.push(next)}
 ;(d.moves??=[]).unshift(row)
 return row
}
function history(d,m,f){return (d.moves||[]).filter(x=>x.mid===m?.id&&normal(f.color)==normal(x.color))}
export function reconcile(d,filas,meta,create){
 const batch={id:crypto.randomUUID(),at:new Date().toISOString(),by:rol,...meta,filas}
 const counts=new Map()
 for(const f of filas)counts.set(key(f),(counts.get(key(f))||0)+1)
 for(const f of filas){
 const options=d.mats.filter(m=>identity(m.nombre)===identity(f.material)),m=options[0]
 const events=history(d,m,f),prev=m?.stock.find(s=>normal(s.color)==normal(f.color))
 const physical=events.filter(x=>['Recepción','Anulación','Salida','Devolución','Entrada'].includes(x.kind))
 const later=physical.filter(x=>f.fecha&&day(x.at)>f.fecha)
 f.delta=later.reduce((n,x)=>n+x.after-(x.before??0),0)
 f.proposed=Number((f.cantidad+f.delta).toFixed(6));f.last=events[0]?.id||null
 const invalid=!Number.isFinite(f.cantidad)||f.cantidad<0||f.proposed<0||esUnidadEntera(m?.unidadCompra||f.unidad)&&!Number.isInteger(f.proposed)
 f.problem=counts.get(key(f))>1||options.length>1?'Material o color duplicado':invalid?'Cantidad incompatible':f.fecha>today()?'Fecha futura':m&&unitKey(m.unidadCompra)!==unitKey(f.unidad)?'Unidad distinta de la ficha':m&&!prev&&m.stock.length&&!f.color?'Falta especificar color':null
 f.reason=f.problem||(!f.fecha&&prev?'Sin fecha de corte':physical.some(x=>day(x.at)===f.fecha)?'Movimiento el mismo día del conteo':events.some(x=>!physical.includes(x)&&x.cut>=f.fecha)&&f.proposed!==prev?.cantidad?'Existe un conteo igual o más reciente':prev&&!events.length&&f.fecha<day(prev.actualizadoEn)&&f.proposed!==prev.cantidad?'El stock registrado es más reciente':null)
 if(f.piezas){
   if(f.piezas.some(x=>!Number.isInteger(x.n)||x.n<1||x.l<=0||x.l>(m?.standard||6000)))f.reason=f.problem='Verifica largos y unidades antes de importar'
   else if(m&&prev&&!f.problem){
    const pieces=d.pieces.filter(p=>p.mid===m.id&&p.n)
    const shape=xs=>xs.map(x=>[x.l,x.n,x.w||0].join('/')).sort().join('|')
    if(shape(pieces)===shape(f.piezas)&&prev.cantidad===f.cantidad){f.status='Sin cambio';f.materialId=m.id;f.reason=null;continue}
    if(events.length||d.pendingLengths.some(x=>x.mid===m.id)||d.cutLog?.some(x=>x.mid===m.id)||!pieces.length)f.reason='Largos sin fecha y cambios locales. Verifica las piezas.'
    else f.reason=null
   }
 }
 if(m&&(f.proposed<held(d,m.id,f.color)||f.piezas&&held(d,m.id,f.color)>0))f.reason=f.problem='Conflicto con una reserva activa'
 if(f.reason){f.status='Pendiente';continue}
 let v=m||create(f.material,f.tipo,f.unidad);f.materialId=v.id
 f.status=!m?'Creado':prev?.cantidad===f.proposed?'Sin cambio':'Actualizado'
 if(f.piezas){f.former=d.pieces.filter(p=>p.mid===v.id);d.pieces=d.pieces.filter(p=>p.mid!==v.id);d.pieces.push(...f.piezas.map(x=>({...x,mid:v.id,id:crypto.randomUUID(),source:meta.name})))}
 if(f.piezas&&f.former.length)f.status='Actualizado'
 if(f.status!=='Sin cambio' ||f.fecha&&f.fecha>day(prev.actualizadoEn))f.move=move(d,v,f.color,f.proposed,'Excel',meta.name,f.fecha,batch.id).id
 }
 ;(d.imports??=[]).unshift(batch)
 return batch
}
export function decide(d,b,f,value){
 if(b.undone||f.status!=='Pendiente')throw Error('Esta fila ya se procesó.')
 if(value!==null){
 let v=d.mats.find(m=>m.id==f.materialId)
 if(!v||f.problem)throw Error('Corrige el archivo y vuelve a cargarlo.')
 if((history(d,v,f)[0]?.id||null)!==f.last)throw Error('El stock cambió. Conserva el actual y revisa el conteo.')
 if(f.piezas){
 if(held(d,v.id,f.color))throw Error('Revisa las reservas activas antes de cambiar las piezas.')
 if(value!==f.cantidad)throw Error("El saldo debe coincidir con la suma de las piezas.")
 f.former=d.pieces.filter(p=>p.mid===v.id)
 f.held=d.pendingLengths.filter(p=>p.mid===v.id)
 d.pendingLengths=d.pendingLengths.filter(p=>p.mid!==v.id)
 d.pieces=d.pieces.filter(p=>p.mid!==v.id).concat(f.piezas.map(x=>({...x,id:crypto.randomUUID(),mid:v.id,source:b.name})))
 }
 f.move=move(d,v,f.color,value,'Conciliación',b.name,today(),b.id).id
 }
 f.status=value===null?'Conservado':'Conciliado';f.resolved=value;f.resolvedBy=session?.id||rol;f.resolvedAt=new Date().toISOString()
}
export function undo(d,b){
 if(b.undone)throw Error('Carga ya revertida')
 for(let f of b.filas.filter(f=>f.move)){
 let m=d.mats.find(m=>m.id==f.materialId),last=history(d,m,f)[0]
 if(last?.id!==f.move)throw Error('No se puede revertir porque hubo cambios posteriores en '+f.material+'. Revisa Movimientos.')
 if(f.former&&held(d,m.id,f.color))throw Error('Hay piezas reservadas.');if(f.former){d.pieces=d.pieces.filter(x=>x.mid!==m.id).concat(f.former);d.pendingLengths=d.pendingLengths.filter(x=>x.mid!==m.id).concat(f.held||[])}
 const rev=move(d,m,f.color,last.before,'Reversión',b.name,today(),b.id)
 if(last.prev)Object.assign(m.stock.find(s=>normal(s.color)==normal(f.color)),last.prev)
 }
 if(b.gear?.changed){
 if(d.gearVersion!==b.id||d.gearLog?.some(x=>x.at>=b.at||x.end>=b.at)||d.lastConfirm>=b.at)throw Error('Hay cambios posteriores en herramientas. No se revirtió la carga.')
 d.tools=b.prevGear;d.gearVersion=b.prevVersion
 }
 b.undone=new Date().toISOString()
}
