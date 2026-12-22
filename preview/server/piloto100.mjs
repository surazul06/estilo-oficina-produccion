import {replay,compare} from './plant89.mjs'
import {rentabilidad} from './rc99.mjs'
import {enabled,record} from './activity91.mjs'

// Adapt only the V96 storage templates. The previous snapshot is read once.
export const aislar100=c=>adaptar(c,{eo95_:'eo99_',eo96_:'eo100_',rc96_:'rc100_',ext96_:'ext100_'})
export const aislar101=c=>adaptar(c,{eo95_:'eo100_',eo96_:'eo101_',rc96_:'rc101_',ext96_:'ext101_'})
export const aislar102=c=>adaptar(c,{eo95_:'eo101_',eo96_:'eo102_',rc96_:'rc102_',ext96_:'ext102_'})
export const aislar103=c=>adaptar(c,{eo95_:'eo102_',eo96_:'eo103_',rc96_:'rc103_',ext96_:'ext103_'})
export const aislar104=c=>adaptar(c,{eo95_:'eo103_',eo96_:'eo104_',rc96_:'rc104_',ext96_:'ext104_'})
export const aislar105=c=>adaptar(c,{eo95_:'eo104_',eo96_:'eo105_',rc96_:'rc105_',ext96_:'ext105_'})
export const aislar106=c=>adaptar(c,{eo95_:'eo105_',eo96_:'eo106_',rc96_:'rc106_',ext96_:'ext106_'})
export const aislar107=c=>adaptar(c,{eo95_:'eo106_',eo96_:'eo107_',rc96_:'rc107_',ext96_:'ext107_'})
export const aislar108=c=>adaptar(c,{eo95_:'eo107_',eo96_:'eo108_',rc96_:'rc108_',ext96_:'ext108_'})
export const aislar109=c=>adaptar(c,{eo95_:'eo108_',eo96_:'eo109_',rc96_:'rc109_',ext96_:'ext109_'})
function adaptar(c,map){
 function adapt(q){
  const sql=(typeof q==='string'?q:q.sql).replace(/\b(eo95_|eo96_|rc96_|ext96_)/g,k=>map[k])
  return typeof q==='string'?sql:{...q,sql}
 }
 return {execute:q=>c.execute(adapt(q)),batch:(qs,m)=>c.batch(qs.map(adapt),m)}
}
const exigir=(ok,status=422)=>{if(!ok)throw Object.assign(Error('Control de piloto'),{status})}
export function resumen100(d,rev){
 const last=d.piloto100?.at(-1)
 const corte=last?.rev===rev?last.corte:rev
 const state=replay(d),grupos=new Map()
 for(const o of d.production86||[]){
  const k=o.projectId94?'p:'+o.projectId94:'o:'+o.id
  if(!grupos.has(k))grupos.set(k,[])
  const cost=compare(d,state,o)
  grupos.get(k).push({o,cost,done:cost.complete})
 }
 const proyectos=Array.from(grupos,([clave,jobs])=>{
  const r=d.finanzas99?.findLast(x=>x.clave===clave)
  return {clave,nombre:jobs[0].o.project+' · '+jobs.map(x=>x.o.code).join(', '),venta:r?.venta,...rentabilidad(jobs,r)}
 })
 return {rev,corte,proyectos}
}
export async function registrar100(db,user,b){
 exigir(user.role==='admin',403)
 const row=await db.leer94(),prev=JSON.parse(row.payload),rev=Number(row.revision)
 enabled(prev,user)
 exigir(b?.rev===rev,409)
 const {area,estado,nota}=b
 exigir(['almacen','compras','producto','planta','movil','accesos','respaldo','finanzas','despacho','estaciones','reversion'].includes(area))
 exigir(['conforme','observado'].includes(estado)&&typeof nota==='string'&&nota.trim().length>=4&&nota.length<=300)
 const {corte,proyectos}=resumen100(prev,rev)
 const at=new Date().toISOString(),entry={version:'11.5',rev:rev+1,corte,by:user.id,at,area,estado,nota:nota.trim()}
 if(area==='finanzas'){
  const p=proyectos.find(x=>x.clave===b.clave)
  exigir(p?.utilidad!=null&&[b.venta,b.costo].every(n=>Number.isFinite(n)&&n>=0&&n<=1e10&&Math.round(n*100)/100===n))
  const dif=n=>Math.round(n*100)/100
  Object.assign(entry,{clave:p.clave,nombre:p.nombre,venta:b.venta,costo:b.costo,difVenta:dif(p.venta-b.venta),difCosto:dif(p.costo-b.costo)})
  if(entry.difVenta||entry.difCosto)entry.estado='observado'
 }
 const d={...prev,piloto100:[...(prev.piloto100||[]),entry]}
 d.history91=record(prev,d,user,[],rev+1,at)
 exigir(Buffer.byteLength(JSON.stringify(d))<=1500000,413)
 await db.guardar94(d,prev,rev,user.id,at)
 return entry
}
export const aislar110=c=>adaptar(c,{eo95_:'eo109_',eo96_:'eo110_',rc96_:'rc110_',ext96_:'ext110_'})
export const aislar111=c=>adaptar(c,{eo95_:'eo110_',eo96_:'eo111_',rc96_:'rc111_',ext96_:'ext111_'})
export const aislar112=c=>adaptar(c,{eo95_:'eo111_',eo96_:'eo112_',rc96_:'rc112_',ext96_:'ext112_'})
export const aislar113=c=>adaptar(c,{eo95_:'eo112_',eo96_:'eo113_',rc96_:'rc113_',ext96_:'ext113_'})
export const aislar114=c=>adaptar(c,{eo95_:'eo113_',eo96_:'eo114_',rc96_:'rc114_',ext96_:'ext114_'})
export const aislar115=c=>adaptar(c,{eo95_:'eo114_',eo96_:'eo115_',rc96_:'rc115_',ext96_:'ext115_'})
