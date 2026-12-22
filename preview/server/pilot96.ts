import {informe104} from './piloto104'
import {conciliar102,persistidas102} from './conciliar102'
import {almacen95,instalar95,comprobar95} from './release95'
import {allowed,settings} from './service.mjs'
import {respaldar96} from './backup96'
const fallo=status=>{throw Object.assign(Error('Control del piloto detenido'),{status})}
const material='TEXT NOT NULL REFERENCES rc96_material(id)'
const orden='TEXT REFERENCES rc96_item_proyecto(id)'
const producto='TEXT NOT NULL REFERENCES rc96_modelo(id)'
const positivo='REAL NOT NULL CHECK(cantidad>0)'
const tablas={
 proyecto:{id:'TEXT NOT NULL UNIQUE',codigo:'TEXT NOT NULL UNIQUE',nombre:'TEXT NOT NULL',cliente:'TEXT NOT NULL',norma:'TEXT'},
 orden:{id:'TEXT UNIQUE NOT NULL REFERENCES rc96_item_proyecto(id)',proyecto:'TEXT REFERENCES ext96_proyecto(id)',codigo:'TEXT NOT NULL UNIQUE',estado:'TEXT'},
 componente:{orden:orden+' NOT NULL',material,color:'TEXT',cantidad:positivo,unidad:'TEXT',largo:'REAL'},
 ficha:{id:'TEXT NOT NULL UNIQUE',producto,revision:'INTEGER NOT NULL',nombre:'TEXT',base:'REAL NOT NULL CHECK(base>0)',estado:'TEXT'},
 bom:{ficha:'TEXT NOT NULL REFERENCES ext96_ficha(id)',material,color:'TEXT',cantidad:positivo,merma:'REAL',largo:'REAL',ancho:'REAL'},
 costo:{producto,token:'TEXT',total:'REAL NOT NULL CHECK(total>=0)',unitario:'REAL',fecha:'TEXT'},
 herramienta:{id:'TEXT NOT NULL UNIQUE',nombre:'TEXT NOT NULL',cantidad:'INTEGER CHECK(cantidad>=0)',area:'TEXT'},
 pieza:{material,largo:'REAL NOT NULL CHECK(largo>0)',ancho:'REAL',cantidad:positivo,color:'TEXT'},
 reserva:{id:'TEXT NOT NULL UNIQUE',material,orden,color:'TEXT',cantidad:'REAL NOT NULL CHECK(cantidad>=0)',cerrada:'INTEGER'},
 movimiento:{id:'TEXT UNIQUE NOT NULL',material,color:'TEXT',antes:'REAL',despues:'REAL',clase:'TEXT',fecha:'TEXT',actor:'TEXT'},
 turno:{id:'TEXT UNIQUE NOT NULL',orden:orden+' NOT NULL',estacion:'TEXT',persona:'TEXT',dia:'TEXT',minutos:'INTEGER'},
 planta:{id:'TEXT UNIQUE NOT NULL',orden,turno:'TEXT REFERENCES ext96_turno(id)',tipo:'TEXT NOT NULL',unidades:'REAL',minutos:'REAL',actor:'TEXT',fecha:'TEXT'},
 carga:{id:'TEXT NOT NULL UNIQUE',nombre:'TEXT',archivo:'TEXT',fecha:'TEXT',actor:'TEXT'},
 perfil:{usuario:'TEXT NOT NULL UNIQUE',area:'TEXT NOT NULL'},
 historial:{revision:'INTEGER UNIQUE',actor:'TEXT',fecha:'TEXT'}
}
function filas(d){
 const ops=d.production86||[],productos=d.products87||[],eventos=d.plant89||[]
 const fichas=productos.flatMap(p=>[...p.versions,...(p.draft?[p.draft]:[])].map(v=>({id:JSON.stringify([p.id,v.rev]),v,p})))
 return {
 proyecto:(d.projects94||[]).map(x=>[x.id,x.codigoOp,x.nombre,x.cliente,x.normaAplicable]),
 orden:ops.map(o=>[o.id,o.projectId94,o.code,o.closed?'cerrada':'activa']),
 componente:ops.flatMap(o=>o.lines.map(l=>[o.id,l.mid,l.color,l.qty,l.unit,l.length])),
 ficha:fichas.map(({id,p,v})=>[id,p.id,v.rev,v.name,v.base,p.draft===v?'borrador':'publicada']),
 bom:fichas.flatMap(({id,v})=>v.lines.map(l=>[id,l.mid,l.color,l.qty,l.waste,l.length,l.width])),
 costo:(d.costs88||[]).map(x=>[x.productId,x.token,x.total,x.unit,x.at]),
 herramienta:d.tools.map(t=>[t.id,t.name,d.confirmed?.[t.id]??(t.review?null:t.count),t.dept]),
 pieza:d.pieces.map(x=>[x.mid,x.l,x.w,x.n,x.color]),
 reserva:(d.reservas||[]).map(x=>[x.id,x.mid,x.productionId,x.color,x.qty,+!!x.closed]),
 movimiento:d.moves.map(x=>[x.id,x.mid,x.color,x.before,x.after,x.kind,x.at,x.by]),
 turno:eventos.filter(x=>x.kind==='plan').map(x=>[x.id,x.op,x.station,x.worker,x.date,x.duration]),
 planta:eventos.map(x=>[x.id,x.op,x.task,x.kind,x.units,x.minutes,x.by,x.at]),
 carga:d.imports.map(x=>[x.id,x.name,x.fileId,x.at,x.by]),
 perfil:(d.scopes90||[]).map(x=>[x.id,x.area]),
 historial:(d.history91||[]).map(x=>[x.rev,x.by,x.at])
 }
}
const lista=Object.entries(tablas)
function extensiones(d,inicio,prev){
 const data=filas(d)
 const anterior=prev?filas(prev):null
 const actualizadas=anterior?lista.filter(([t])=>JSON.stringify(data[t])!==JSON.stringify(anterior[t])):lista
 const antes=inicio?[]:actualizadas.slice().reverse().map(([t])=>'DELETE FROM ext96_'+t)
 const despues:any[]=[]
 for(const [t,cols] of actualizadas){
  if(inicio)despues.push('CREATE TABLE ext96_'+t+'(pos INTEGER PRIMARY KEY,'+Object.entries(cols).map(([k,v])=>k+' '+v).join(',')+')')
  if(data[t].length)despues.push({sql:'INSERT INTO ext96_'+t+' SELECT key,'+Object.keys(cols).map((_,i)=>"json_extract(value,'$["+i+"]')").join(',')+' FROM json_each(?)',args:[JSON.stringify(data[t])]})
 }
 return {antes,despues}
}
// Rewrite only internal template identifiers in one pass. Values never enter SQL.
function traducir(q){
 const sql=(typeof q==='string'?q:q.sql).replace(/\b(eo94_|eo95_|rc95_)/g,k=>({eo94_:'eo95_',eo95_:'eo96_',rc95_:'rc96_'})[k])
 return typeof q==='string'?sql:{...q,sql}
}
const aislada=c=>({execute:q=>c.execute(traducir(q)),batch:(lote,modo)=>c.batch(lote.map(traducir),modo),extensiones})
export const almacen96=c=>({...almacen95(aislada(c)),control95:()=>control96(c),copia96:io=>copia96(c,io)})
const coincide=(a,b)=>a===b||typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<1e-9
const consulta=lista.map(([t,cols])=>"SELECT '"+t+"' tabla,pos,json_array("+Object.keys(cols).join(',')+") fila FROM ext96_"+t).join(' UNION ALL ')+' ORDER BY pos'
export async function control96(c){
 const r=await comprobar95(aislada(c))
 const a=await almacen96(c).leer94()
 const datos=JSON.parse(a.payload),data=filas(datos),totales={}
 const lotes=(await c.execute('SELECT id,cantidad FROM rc96_item_proyecto')).rows
 const cantidades=(await c.execute(persistidas102)).rows
 const salidas=(await c.execute('SELECT id,item_id,cantidad,documento,fecha,anulado_en FROM rc96_despacho')).rows
 const rows=(await c.execute(consulta)).rows
 if(a.revision!==r.revision||(await almacen96(c).leer94(true)).revision!==r.revision)fallo(409)
 for(const o of datos.production86||[])if((o.bom87||o.lote104)&&lotes.find(x=>x.id===o.id)?.cantidad!==(o.bom87?.units??o.lote104.cantidad))fallo(422)
 const eventos=datos.despachos103||[]
 const registradas=new Map(salidas.map(x=>[x.id,x] as const))
 for(const e of eventos.filter(x=>!x.anula)){
  const fila=registradas.get(e.id) as any
  const baja=eventos.find(x=>x.anula===e.id)
  if(!fila||fila.item_id!==e.op||fila.cantidad!==e.cantidad||fila.documento!==(e.documento||null)||fila.fecha!==Date.parse(e.at)||fila.anulado_en!==(baja?Date.parse(baja.at):null))fallo(422)
  registradas.delete(e.id)
 }
 if(registradas.size)fallo(422)
 const lineasConciliadas=conciliar102(datos.orders||[],null,cantidades)
 verificarFilas(data,rows,totales,422)
 return {...r,extensiones:totales,lineasConciliadas,auditoria:informe104(datos)}
}
export async function instalar96(env,c){
 if(!allowed(env)||!settings(env).sql)fallo(403)
 await instalar95(env,aislada(c))
 return control96(c)
}
export async function copia96(c,io){
 const r=await control96(c)
 const a=await almacen96(c).leer94()
 if(a.revision!==r.revision)fallo(409)
 return respaldar96(io,a.payload,a.revision)
}

function verificarFilas(data,rows,totales,status){
 for(const [t] of lista){
  const parcial=rows.filter(x=>x.tabla===t)
  if(parcial.length!==data[t].length||parcial.some((x,i)=>x.pos!==i||JSON.parse(x.fila).some((v,j)=>!coincide(v,data[t][i][j]??null))))fallo(status)
  totales[t]=parcial.length
 }
}
export async function comprobarExtensiones(c,d){
 const totales:Record<string,number>={}
 verificarFilas(filas(d),(await c.execute(consulta)).rows,totales,409)
 return totales
}
