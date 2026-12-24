import {despacho103} from './despacho103'
import {review} from '../web/reviewQueue'
import {replay} from './plant89.mjs'
import {normalizarTexto} from '../../src/domain/texto'

function exigir(ok,status=422){
 if(!ok)throw Object.assign(Error('Revisa la cantidad y el responsable del lote.'),{status})
}
export function lotes104(d,prev,perfil,usuario){
 const anteriores=new Map<string,any>((prev.production86||[]).map(o=>[o.id,o]))
 for(const o of d.production86||[]){
  const old=anteriores.get(o.id)
  if(old?.lote104){
   exigir(JSON.stringify(old.lote104)===JSON.stringify(o.lote104),409)
   continue
  }
  if(o.lote104===undefined)continue
  const x=o.lote104
  exigir(!o.bom87&&x&&Object.keys(x).sort().join()==='at,by,cantidad')
  exigir(perfil==='admin'||(!old&&['almacen','editor'].includes(perfil)),403)
  exigir(x.by===usuario&&typeof x.at==='string'&&Number.isFinite(Date.parse(x.at)))
  exigir(Number.isSafeInteger(x.cantidad)&&x.cantidad>0&&x.cantidad<=1000000)
 }
}

export function informe104(d){
 const sinLote:string[]=[],sinFinal:string[]=[],excesos:string[]=[]
 const tareas=replay(d).tasks.filter(t=>t.state!=='Anulada')
 let manuales=0,despachadas=0,pendientes=0
 for(const o of d.production86||[]){
  if(!o.bom87)manuales++
  if(!o.bom87&&!o.lote104){sinLote.push(o.code);continue}
  const r=despacho103(d,o)
  despachadas+=r.despachadas
  pendientes+=r.pendientes
  for(const f of r.finales){
   const finales=tareas.filter(t=>t.op===o.id&&f.estaciones.includes(normalizarTexto(t.station)))
   if(!finales.length)sinFinal.push(o.code+' · '+f.nombre)
   if(finales.reduce((n,t)=>n+t.units,0)>r.cantidad)excesos.push(o.code+' · '+f.nombre)
  }
 }
 const excel=review(d)
 return {sinConteo:d.mats.filter(m=>!m.stock.length).length,manuales,sinLote,sinFinal,excesos,despachadas,pendientes,
  excel:{total:excel.total,herramientas:excel.tools.length,largos:excel.lengths.length,saldos:excel.balances.length,omitidos:excel.omitted.length}}
}
