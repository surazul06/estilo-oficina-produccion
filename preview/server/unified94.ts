import {ejecutar92} from './runtime92'
import {replay} from './plant89.mjs'
import {esUnidadEntera} from '../../src/domain/unidades'
import {normalizarTexto} from '../../src/domain/texto'

const tablas={
 mats:'materiales',orders:'pedidos',docs:'comprobantes',moves:'movimientos',pieces:'piezas',
 imports:'importaciones',cutLog:'cortes',pendingLengths:'largos',tools:'herramientas',
 products87:'productos',production86:'ordenes',reservas:'reservas',events84:'kardex',
 costs88:'costos',plant89:'planta',suppliers85:'proveedores',history91:'historial',
 projects94:'proyectos',pilotLog94:'actividad_piloto',review94:'conciliacion'
}
const lista=Object.entries(tablas)
const exigir=(v,status=422)=>{if(!v)throw Object.assign(Error('Revisar datos de la versión'),{status})}
export const esquema94=[
 'CREATE TABLE eo94_control(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL CHECK(revision>0),actor TEXT NOT NULL,saved TEXT NOT NULL,base TEXT NOT NULL,origen INTEGER NOT NULL,piloto INTEGER NOT NULL)',
 ...lista.flatMap(([,t])=>[
  'CREATE TABLE eo94_'+t+'(pos INTEGER PRIMARY KEY,registro TEXT NOT NULL CHECK(json_valid(registro)))',
  "CREATE INDEX eo94_"+t+"_id ON eo94_"+t+"(json_extract(registro,'$.id'))"
 ]),
 "CREATE VIEW eo94_stock AS SELECT m.registro->>'$.id' material,s.value->>'$.color' color,s.value->>'$.cantidad' cantidad FROM eo94_materiales m,json_each(m.registro,'$.stock') s",
 "CREATE VIEW eo94_fichas AS SELECT p.registro->>'$.id' producto,v.value->>'$.rev' revision,v.value ficha FROM eo94_productos p,json_each(p.registro,'$.versions') v UNION ALL SELECT registro->>'$.id',registro->>'$.draft.rev',registro->'$.draft' FROM eo94_productos WHERE registro->>'$.draft' IS NOT NULL",
 "CREATE VIEW eo94_bom AS SELECT f.producto,f.revision,l.value->>'$.mid' material,l.value->>'$.qty' cantidad,l.value detalle FROM eo94_fichas f,json_each(f.ficha,'$.lines') l",
 "CREATE VIEW eo94_partes AS SELECT registro->>'$.op' orden,registro->>'$.task' tarea,registro->>'$.units' unidades,registro->>'$.minutes' minutos FROM eo94_planta WHERE registro->>'$.kind'='log'",
 "CREATE VIEW eo94_lineas AS SELECT p.registro->>'$.id' pedido,l.value->>'$.materialId' material,l.value detalle FROM eo94_pedidos p,json_each(p.registro,'$.lineas') l"
]
const union=lista.map(([k,t])=>"SELECT '"+k+"' campo,pos,registro FROM eo94_"+t).join(' UNION ALL ')
const lectura="SELECT base,revision,actor,saved,NULL campo,-1 pos,NULL registro FROM eo94_control UNION ALL SELECT NULL,NULL,NULL,NULL,campo,pos,registro FROM ("+union+") ORDER BY pos"
export async function leer94(c,head=false){
 if(head)return (await c.execute("SELECT revision,actor,saved,json_extract(base,'$.disabled91') disabled FROM eo94_control WHERE id=1")).rows[0]
 const [meta,...filas]=(await c.execute(lectura)).rows
 exigir(meta,503)
 const d=JSON.parse(meta.base)
 for(const f of filas)d[f.campo].push(JSON.parse(f.registro))
 return {revision:meta.revision,actor:meta.actor,saved:meta.saved,payload:JSON.stringify(d)}
}
const igual=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function validar(d,anterior){
 const ids=new Set(d.mats.map(m=>m.id))
 exigir(ids.size===d.mats.length)
 for(const m of d.mats){
  const colores=new Set()
  for(const s of m.stock){
   const color=normalizarTexto(s.color||'')
   exigir(!colores.has(color)&&Number.isFinite(s.cantidad)&&s.cantidad>=0&&(!esUnidadEntera(m.unidadCompra)||Number.isInteger(s.cantidad)))
   colores.add(color)
  }
 }
 for(const t of d.tools){
  exigir(Number.isInteger(t.count)&&t.count>=0)
  const cantidad=d.confirmed?.[t.id]
  if(cantidad!=null)exigir(Number.isSafeInteger(cantidad)&&cantidad>=0)
 }
 for(const p of d.pieces)exigir(ids.has(p.mid)&&Number.isInteger(p.n)&&p.n>0&&Number.isFinite(p.l)&&p.l>0)
 for(const r of d.reservas||[])if(!r.closed)exigir(ids.has(r.mid)&&Number.isFinite(r.qty)&&r.qty>=0)
 for(const o of d.orders)for(const l of o.lineas){
  exigir(ids.has(l.materialId)&&l.cantidad>0)
  const compras=l.compras.filter(k=>!k.anulada)
  exigir(compras.reduce((n,k)=>n+k.cantidad,0)<=l.cantidad+1e-6)
  for(const k of compras)exigir(k.recepciones.filter(r=>!r.anulada).reduce((n,r)=>n+r.cantidad,0)<=k.cantidad+1e-6)
 }
 for(const p of d.products87||[])for(const v of [...p.versions,...(p.draft?[p.draft]:[])])for(const l of v.lines)exigir(ids.has(l.mid))
 for(const op of d.production86||[])if(op.projectId94)exigir(d.projects94?.some(p=>p.id===op.projectId94))
 if(anterior){
  exigir(igual(anterior.pilotLog94,d.pilotLog94),403)
  exigir(igual(anterior.review94,d.review94),403)
  for(const p of anterior.projects94||[])exigir(d.projects94?.some(v=>igual(p,v)),409)
 }
 const codigos=new Set()
 for(const p of d.projects94||[]){
  exigir(p.id&&p.nombre?.trim()&&p.cliente?.trim()&&p.codigoOp?.trim()&&!codigos.has(normalizarTexto(p.codigoOp)))
  codigos.add(normalizarTexto(p.codigoOp))
 }
 replay(d)
}
export async function lote94(d,prev,rev,actor,saved,origen=0,piloto=0,exportar?){
 validar(d,prev)
 if(exportar||!prev||['mats','orders','products87','production86','docs','plant89','suppliers85'].some(k=>!igual(prev[k],d[k]))){
  try{await ejecutar92(d,exportar)}catch{exigir(false)}
 }
 const base={...d},lote:any[]=[]
 for(const [k,t] of lista){
  if(d[k]!==undefined){exigir(Array.isArray(d[k]));base[k]=[]}
  if(igual(prev?.[k],d[k]))continue
  if(prev?.[k]?.length)lote.push('DELETE FROM eo94_'+t)
  if(d[k]?.length)lote.push({sql:'INSERT INTO eo94_'+t+'(pos,registro) SELECT key,value FROM json_each(?)',args:[JSON.stringify(d[k].map(x=>JSON.stringify(x)))]})
 }
 const meta=JSON.stringify(base)
 lote.unshift(prev?{sql:'UPDATE eo94_control SET revision=CASE WHEN revision=? THEN revision+1 ELSE -1 END,actor=?,saved=?,base=? WHERE id=1',args:[rev,actor,saved,meta]}:
 {sql:'INSERT INTO eo94_control VALUES(1,?,?,?,?,?,?)',args:[rev,actor,saved,meta,origen,piloto]})
 return lote
}
export function almacen94(c){
 return {
  leer94:(head=false)=>leer94(c,head),
  async guardar94(d,prev,rev,actor,saved){
   const lote=await lote94(d,prev,rev,actor,saved)
   try{await c.batch(lote,'write')}catch(e){
    if(Number((await leer94(c,true)).revision)!==rev)exigir(false,409)
    throw e
   }
  },
  execute:(q)=>c.execute(q)
 }
}
