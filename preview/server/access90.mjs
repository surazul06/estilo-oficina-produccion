const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const reject=status=>{throw Object.assign(Error('No autorizado'),{status})}
export function profile(user,data){
 if(user.role!=='editor')return user.role
 return data?.scopes90?.find(x=>x.id===user.id)?.area||'editor'
}
export function read90(data,admin){
 if(admin)return data
 const copy={...data}
 delete copy.costs88
 delete copy.finanzas99
 delete copy.piloto100
 if(data.plant89)copy.plant89=data.plant89.filter(x=>x.kind!=='cost')
 return copy
}
export function merge90(data,previous,user,users){
 if(user.role==='admin'?!same(data.piloto100,previous.piloto100):Object.hasOwn(data,'piloto100'))reject(403)
 const scopes=data.scopes90??[]
 const area=profile(user,previous)
 if(user.role==='admin'){
  if(!Array.isArray(scopes)||new Set(scopes.map(x=>x.id)).size!==scopes.length)reject(422)
  for(const x of scopes){
   if(!['editor','almacen','planta','consulta'].includes(x.area))reject(422)
   if(!users.some(u=>u.id===x.id&&u.role==='editor')&&!previous.scopes90?.some(y=>same(x,y)))reject(403)
  }
  return data
 }
 if(Object.hasOwn(data,'finanzas99')||area==='consulta'||!same(previous.scopes90,data.scopes90)||data.costs88?.length)reject(403)
 const old=previous.plant89||[],visible=old.filter(x=>x.kind!=='cost'),sent=data.plant89||[]
 if(!same(sent.slice(0,visible.length),visible))reject(409)
 const added=sent.slice(visible.length)
 if(added.some(x=>x.kind==='cost')||area==='almacen'&&added.length)reject(403)
 const merged={...data}
 if(area==='planta'){
  const without=({plant89,...rest})=>rest
  if(!same(without(read90(previous,false)),without(data)))reject(403)
 }
 if(previous.piloto100)merged.piloto100=previous.piloto100
 if(previous.finanzas99)merged.finanzas99=previous.finanzas99
 if(previous.costs88)merged.costs88=previous.costs88
 if(previous.plant89||data.plant89)merged.plant89=[...old,...added]
 return merged
}
