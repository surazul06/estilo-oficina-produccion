// Append-only work log. Local calendar and time inputs use Lima wall time.
const check=(ok,message)=>{if(!ok)throw Error(message)}
const name=x=>typeof x==='string'&&!!x.trim()&&x.length<=120
const number=x=>Number.isInteger(x)&&x>=0&&x<=1000000
const key=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ')
const day=x=>/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x)
export const lima=(now=Date.now())=>new Date(now-18000000).toISOString().slice(0,16)
export const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
export const end=t=>t.date+'T'+clock(t.start+t.duration)
const same=(a,b)=>key(a)===key(b)
const resources=t=>[['Persona',t.worker],...(t.machine?[['Máquina',t.machine]]:[])]
const resourceId=(type,label)=>type+'|'+key(label)
export function replay(d){
 const tasks=[],limits=new Map(),costs=new Map(),ids=new Set()
 for(const e of d.plant89||[]){
  check(name(e.id)&&!ids.has(e.id)&&name(e.by)&&Number.isFinite(Date.parse(e.at)),'Registro inválido.')
  ids.add(e.id)
  if(e.kind==='capacity'){
   check(['Máquina','Persona'].includes(e.type)&&name(e.label)&&number(e.minutes)&&e.minutes<=1440&&day(e.date),'Revisa el recurso y los minutos disponibles.')
   limits.set(e.date+'|'+resourceId(e.type,e.label),e)
   continue
  }
  const o=d.production86?.find(x=>x.id===e.op)
  check(o,'La OP no existe.')
  if(e.kind==='cost'){
   for(const k of ['materials','labRate','macRate','other'])check(Number.isFinite(e[k])&&e[k]>=0&&e[k]<=1e8,'Completa los costos reales. Usa cero si no corresponde.')
   costs.set(o.id,e)
   continue
  }
  const t=e.kind==='plan'?null:tasks.find(x=>x.id===e.task)
  if(e.kind==='plan'||e.kind==='edit'){
   check(e.kind==='plan'||t&&t.op===o.id&&t.state==='Programada','Solo puedes reprogramar antes de iniciar.')
   check(name(e.station)&&name(e.worker)&&(!e.machine||name(e.machine)),'Indica estación y responsable.')
   check(day(e.date)&&number(e.start)&&number(e.duration)&&e.duration>0&&e.start+e.duration<=1440,'El turno debe caber en el día elegido.')
   check(number(e.target)&&e.target>0,'Indica la meta en unidades enteras.')
   for(const x of tasks){
    if(x===t||x.state==='Anulada'||x.date!==e.date||x.start>=e.start+e.duration||x.start+x.duration<=e.start)continue
    const clash=same(x.worker,e.worker)?e.worker:x.machine&&e.machine&&same(x.machine,e.machine)?e.machine:null
    check(!clash,clash+' ya tiene una operación de '+clock(x.start)+' a '+clock(x.start+x.duration)+'.')
   }
   const fields={station:e.station,worker:e.worker,machine:e.machine,date:e.date,start:e.start,duration:e.duration,target:e.target}
   if(t&&e.kind==='edit')Object.assign(t,fields)
   else tasks.push({...fields,id:e.id,op:e.op,state:'Programada',units:0,minutes:0,machineMinutes:0})
   continue
  }
  check(t&&t.op===o.id&& !['Terminada','Anulada'].includes(t.state),'Operación inexistente o cerrada.')
  if(e.kind==='cancel'){
   check(t.state==='Programada'&&name(e.note),'Indica el motivo antes de anular una operación pendiente.')
   t.state='Anulada'
  }else if(e.kind==='start'||e.kind==='resume'){
   check(t.state===(e.kind==='start'?'Programada':'Bloqueada'),'La operación cambió de estado.')
   check(!tasks.some(x=>x.state==='En curso'&&(same(t.worker,x.worker)||t.machine&&x.machine&&same(t.machine,x.machine))),'El responsable o la máquina siguen trabajando en otra operación.')
   t.state='En curso';t.reason=null;t.started??=e.at
  }else if(e.kind==='block'){
   check(t.state==='En curso'&&name(e.note),'Indica qué impide continuar.')
   t.state='Bloqueada';t.reason=e.note
  }else if(e.kind==='log'){
   check(t.state==='En curso'&&number(e.units)&&t.units+e.units<=t.target,'Revisa la cantidad pendiente.')
   check(number(e.minutes)&&e.minutes>0&&e.minutes<=1440&&number(e.machineMinutes)&&e.machineMinutes<=1440&&(t.machine||!e.machineMinutes),'Indica minutos efectivos de trabajo y uso de máquina.')
   t.units+=e.units;t.minutes+=e.minutes;t.machineMinutes+=e.machineMinutes
   if(t.units===t.target){t.state='Terminada';t.finished=e.at}
  }else throw Error('Acción desconocida.')
 }
 return {tasks,limits,costs}
}
export function loads(state,date){
 const map=new Map()
 function entry(type,label){
  const id=resourceId(type,label),limit=state.limits.get(date+'|'+id)
  if(!map.has(id))map.set(id,{id,type,label,minutes:limit?.minutes??480,custom:!!limit,used:0,tasks:[]})
  return map.get(id)
 }
 for(const cap of state.limits.values())if(cap.date===date)entry(cap.type,cap.label)
 for(const t of state.tasks)if(t.date===date&&t.state!=='Anulada'){
  for(const [type,label] of resources(t)){
   const r=entry(type,label);r.used+=t.duration;r.tasks.push(t)
  }
 }
 return [...map.values()].sort((a,b)=>b.used-b.minutes-(a.used-a.minutes))
}
export function flags(t,o,now=lima()){
 const active=!['Anulada','Terminada'].includes(t.state)
 const alerts=[]
 if(t.state==='Bloqueada')alerts.push(t.reason)
 if(active&&end(t)<now)alerts.push('Turno vencido')
 else if(active&&t.state==='Programada'&&t.date+'T'+clock(t.start)<now)alerts.push('Inicio pendiente')
 if(active&&o.due&&(o.due<t.date||o.due<now.slice(0,10)))alerts.push('Entrega en riesgo')
 if(t.minutes>t.duration)alerts.push('Tiempo excedido')
 return alerts
}
export function compare(d,state,o){
 const tasks=state.tasks.filter(x=>x.op===o.id&&x.state!=='Anulada')
 const sum=k=>tasks.reduce((n,t)=>n+t[k],0)
 const labor=sum('minutes'),machine=sum('machineMinutes'),planned=sum('duration'),actual=state.costs.get(o.id)
 const ref=o.bom87,p=d.products87?.find(x=>x.id===ref?.productId)
 const v=p?.versions.find(x=>x.rev===ref.rev)
 const base=v&&d.costs88?.findLast(x=>x.productId===p.id&&x.token===v.token&&x.n===ref.units)
 const total=actual?Math.round(100*(actual.materials+actual.other+labor*actual.labRate/60+machine*actual.macRate/60))/100:null
 return {planned,labor,machine,actual,base,total,complete:tasks.length>0&&tasks.every(t=>t.state==='Terminada')}
}
export function validatePlant(d,prev,user){
 const events=d.plant89??[],old=prev.plant89??[]
 check(Array.isArray(events)&&JSON.stringify(events.slice(0,old.length))===JSON.stringify(old),'Historial modificado.')
 for(const e of events.slice(old.length)){
  check(e.by===user.id&&(user.role==='admin'||user.role==='editor'&&['start','block','resume','log'].includes(e.kind)),'Sin permiso para este registro.')
 }
 if(events.length>old.length)replay(d)
}
