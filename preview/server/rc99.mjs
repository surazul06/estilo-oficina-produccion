const centimos=n=>Math.round(n*100)
export function validar99(d,prev,user){
 const registros=d.finanzas99??[],antes=prev.finanzas99??[]
 const exigir=(ok,status=422)=>{if(!ok)throw Object.assign(Error('Revisar presupuesto del proyecto'),{status})}
 exigir(Array.isArray(registros))
 exigir(JSON.stringify(registros.slice(0,antes.length))===JSON.stringify(antes),409)
 for(const r of registros.slice(antes.length)){
  exigir(user.role==='admin'&&r?.by===user.id,403)
  exigir(Object.keys(r).sort().join()==='at,by,clave,otros,presupuesto,venta'&&typeof r.at==='string'&&Number.isFinite(Date.parse(r.at)))
  exigir(d.projects94?.some(p=>'p:'+p.id===r.clave)||d.production86?.some(o=>!o.projectId94&&'o:'+o.id===r.clave))
  for(const n of [r.venta,r.presupuesto,r.otros])exigir(Number.isFinite(n)&&n>=0&&n<=1e10&&n===centimos(n)/100)
 }
}
export function rentabilidad(jobs,r){
 const con=jobs.filter(j=>Number.isFinite(j.cost?.total))
 const completo=jobs.length>0&&con.length===jobs.length&&jobs.every(j=>j.done&&j.o.closed)
 const costo=con.reduce((n,j)=>n+centimos(j.cost.total),0)+centimos(r?.otros??0)
 const resultado=r&&completo?centimos(r.venta)-costo:null
 return {completo,con:con.length,costo:con.length?costo/100:null,utilidad:resultado==null?null:resultado/100,
 margen:resultado==null||!r.venta?null:Math.round(resultado*10000/centimos(r.venta))/100,
 desvio:r&&completo?(costo-centimos(r.presupuesto))/100:null}
}
export function ventana(inicio,n){
 return Array.from({length:n},(_,i)=>new Date(Date.parse(inicio+'T12:00:00Z')+i*86400000).toISOString().slice(0,10))
}
export function pendientes99(avisos,opts,leidos,user){
 const vistos=new Set(leidos),resultado=[]
 for(const a of avisos){
  if(!opts.tipos.includes(a.tipo)||opts.solo&&(!user||user!==a.persona))continue
  const id=JSON.stringify([a.tipo,a.to,a.titulo,a.detalle,a.persona])
  if(!vistos.has(id)){resultado.push({...a,id});vistos.add(id)}
 }
 return resultado
}
