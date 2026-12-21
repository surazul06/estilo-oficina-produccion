import {profile} from './access90.mjs'
export const areas97={almacen:'Almacén',compras:'Compras',planificacion:'Planificación',planta:'Planta'}
export function habilitado97(u,area,d){
 if(!u||d.disabled91?.includes(u.id)||!Object.hasOwn(areas97,area))return false
 const rol=profile(u,d)
 return rol==='admin'||['almacen','planta'].includes(area)&&(rol==='editor'||rol===area)
}
export function validar97(d,prev,user,usuarios){
 const a=d.asignaciones97??[],antes=prev.asignaciones97??[]
 const fallo=status=>{throw Object.assign(Error('Revisar responsables'),{status})}
 if(user.role!=='admin'&&JSON.stringify(a)!==JSON.stringify(antes))fallo(403)
 if(!Array.isArray(a))fallo(422)
 const claves=new Set()
 for(const x of a){
  const k=JSON.stringify([x?.op,x?.area])
  if(!x||Object.keys(x).sort().join()!=='area,id,op'||claves.has(k)||!d.production86?.some(o=>o.id===x.op))fallo(422)
  if(!habilitado97(usuarios.find(u=>u.id===x.id),x.area,d)&&!antes.some(v=>v.id===x.id&&v.area===x.area&&v.op===x.op))fallo(403)
  claves.add(k)
 }
}
export function paso97(j,pedidos){
 const op='/produccion/'+j.o.id,planta='/planta/'+j.o.id
 const paso=(area,titulo,to=op)=>({area,titulo,to})
 const bloqueo=j.turns.find(t=>t.state==='Bloqueada')
 if(bloqueo)return paso('planta','Resolver bloqueo',planta+'?tarea='+bloqueo.id)
 for(const [estado,area,titulo] of [['Por aprobar','compras','Aprobar compra'],['Por cotizar','compras','Solicitar cotización'],['Por recibir','almacen','Recibir materiales']]){
  const p=pedidos.find(x=>x.estado===estado)
  if(p)return paso(area,titulo,'/pedidos/'+p.id)
 }
 if(j.done&&j.o.closed)return paso(null,'Finalizada')
 if(j.short)return paso('almacen','Revisar faltantes')
 if(!j.o.closed)return paso('almacen',j.delivered?'Cerrar preparación':j.percent===100?'Entregar materiales':'Reservar materiales')
 if(!j.turns.length)return paso('planificacion','Programar turno',planta)
 const t=j.turns.find(t=>t.state==='En curso')||j.turns.find(t=>t.state!=='Terminada')
 return paso('planta',t?.state==='En curso'?'Registrar avance':'Iniciar turno',planta+(t?'?tarea='+t.id:''))
}
// SQL identifiers only, never bind values. The source revision is read once.
export function aislar97(c){
 const traducir=q=>{
  const sql=(typeof q==='string'?q:q.sql).replace(/\b(eo95_|eo96_|rc96_|ext96_)/g,k=>({eo95_:'eo96_',eo96_:'eo97_',rc96_:'rc97_',ext96_:'ext97_'})[k])
  return typeof q==='string'?sql:{...q,sql}
 }
 return {execute:q=>c.execute(traducir(q)),batch:(qs,m)=>c.batch(qs.map(traducir),m)}
}
export function aislar98(c){
 const traducir=q=>{
  const sql=(typeof q==='string'?q:q.sql).replace(/\b(eo96_|eo97_|rc97_|ext97_)/g,k=>({eo96_:'eo97_',eo97_:'eo98_',rc97_:'rc98_',ext97_:'ext98_'})[k])
  return typeof q==='string'?sql:{...q,sql}
 }
 return aislar97({execute:q=>c.execute(traducir(q)),batch:(qs,m)=>c.batch(qs.map(traducir),m)})
}
export function aislar99(c){
 const traducir=q=>{
  const sql=(typeof q==='string'?q:q.sql).replace(/\b(eo97_|eo98_|rc98_|ext98_)/g,k=>({eo97_:'eo98_',eo98_:'eo99_',rc98_:'rc99_',ext98_:'ext99_'})[k])
  return typeof q==='string'?sql:{...q,sql}
 }
 return aislar98({execute:q=>c.execute(traducir(q)),batch:(qs,m)=>c.batch(qs.map(traducir),m)})
}
