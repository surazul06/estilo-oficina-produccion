const groups={
 'Despacho':['despachos103'],
 'Piloto':['piloto100'],
 'Rentabilidad':['finanzas99'],
 'Almacén':['mats','imports','tools','confirmed','moves','pieces','pendingLengths','cutLog','reservas','resolved94'],
 'Compras':['orders','suppliers85','docs'],
 'Productos':['products87','costs88'],
 'Producción':['production86','projects94','asignaciones97'],
 'Planta':['plant89'],
 'Accesos':['scopes90','disabled91']
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function deny(status){throw Object.assign(Error('Acceso restringido'),{status})}
export function enabled(doc,user){
 if(user.role!=='admin'&&doc?.disabled91?.includes(user.id))deny(403)
}
export function record(before,data,user,users,rev,at){
 const disabled=data.disabled91??[]
 if(!same(data.disabled91,before.disabled91)){
  if(user.role!=='admin')deny(403)
  if(!Array.isArray(disabled)||new Set(disabled).size!==disabled.length||
   disabled.some(id=>!users.some(u=>u.id===id&&u.role!=='admin')&&!before.disabled91?.includes(id)))deny(422)
 }
 const modules=Object.entries(groups).filter(([,keys])=>keys.some(k=>!same(before[k]??[],data[k]??[]))).map(([name])=>name)
 const changes=[]
 for(const [xs,ys,accion] of [[before.asignaciones97||[],data.asignaciones97||[],'Retirado'],[data.asignaciones97||[],before.asignaciones97||[],'Asignado']])for(const x of xs)if(!ys.some(y=>y.op===x.op&&y.area===x.area&&y.id===x.id))changes.push([accion,x.id,x.area,data.production86?.find(o=>o.id===x.op)?.code].join(' · '))
 for(const u of users){
  const role=d=>d.disabled91?.includes(u.id)?'suspendido':d.scopes90?.find(x=>x.id===u.id)?.area||u.role
  if(role(before)!==role(data))changes.push(u.id+' · '+role(before)+' → '+role(data))
 }
 const entry={rev,at,by:user.id,modules:modules.length?modules:['Sincronización'],changes}
 return [...(before.history91||[]).slice(-249),entry]
}
