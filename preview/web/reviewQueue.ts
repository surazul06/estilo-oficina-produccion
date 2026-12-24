import {normalizarTexto as norm} from '../../src/domain/texto'
export function review(d){
 const tools=(d.tools||[]).filter(t=>t.review&&d.confirmed?.[t.id]==null)
 const lengths=d.pendingLengths||[]
 const active=d.imports.filter(x=>!x.undone)
 const balances=active.flatMap(b=>b.filas.filter(f=>f.status==='Pendiente').map(f=>({b,f})))
 const omitted=[]
 const seen=new Set()
 for(const b of active)for(const msg of b.avisos||[]){
  const name=msg.match(/«([^»]+)» no tiene cantidades/)?.[1]
  if(!name||seen.has(norm(name)))continue
  seen.add(norm(name))
  if(!d.mats.some(m=>norm(m.nombre)===norm(name)&&m.stock.some(s=>s.actualizadoEn>=b.at)))omitted.push({name,msg,b})
 }
 return {tools,lengths,balances,omitted,total:tools.length+lengths.length+balances.length+omitted.length}
}
