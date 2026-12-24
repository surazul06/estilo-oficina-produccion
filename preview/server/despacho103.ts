import {resumenDespacho,validarDespacho} from '../../src/domain/despacho'
import {puede} from '../../src/domain/permisos'
import {ESTACIONES,resumenDeArea} from '../../src/domain/estaciones'
import {normalizarTexto} from '../../src/domain/texto'
import {replay} from './plant89.mjs'

const exigir=(ok,status=422)=>{if(!ok)throw Object.assign(Error('Revisa la salida, el avance y los permisos de despacho.'),{status})}
const texto=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n
export const area103=m=>['melamina','tablero'].includes(m.tipo)?'melamina':['tubo','perfil'].includes(m.tipo)?'metal':'tercero'
export function despacho103(d,o){
 const cantidad=o.bom87?.units??o.lote104?.cantidad??0
 const eventos=(d.despachos103||[]).filter(x=>x.op===o.id)
 const anulados=new Set(eventos.map(x=>x.anula).filter(Boolean))
 const salidas=eventos.filter(x=>!x.anula&&!anulados.has(x.id))
 const resumen=resumenDespacho(cantidad,salidas)
 const areas=Array.from(new Set<keyof typeof ESTACIONES>(o.lines.map(l=>area103(d.mats.find(m=>m.id===l.mid)))))
 const tareas=replay(d).tasks.filter(t=>t.op===o.id&&t.state!=='Anulada')
 const finales=areas.map(a=>{
  const fin=ESTACIONES[a].at(-1)!
  const comun=areas.filter(k=>ESTACIONES[k].at(-1)===fin).length>1
  const nombre=comun?fin+' '+a:fin
  const estaciones=[nombre,fin+' '+a]
  const total=tareas.reduce((n,t)=>{
   const s=normalizarTexto(t.station)
   return n+(estaciones.includes(s)?t.units:0)
  },0)
  return {nombre,estaciones,terminadas:resumenDeArea(a,{[fin]:total},cantidad).terminadas}
 })
 const listas=finales.length?Math.min(...finales.map(a=>a.terminadas)):0
 return {...resumen,finales,listas,cantidad,eventos,salidas,disponibles:o.closed?Math.max(0,listas-resumen.despachadas):0}
}
export function validar103(d,prev,perfil,usuario){
 const antes=prev.despachos103??[],todos=d.despachos103??[]
 exigir(Array.isArray(todos)&&JSON.stringify(todos.slice(0,antes.length))===JSON.stringify(antes),409)
 const ids=new Set(antes.map(x=>x.id))
 const rol=perfil==='admin'?'admin':['almacen','editor'].includes(perfil)?'almacen':'visor'
 for(let i=antes.length;i<todos.length;i++){
  const e=todos[i]
  exigir(puede(rol,'despacho.registrar')&&e?.by===usuario,403)
  exigir(texto(e.id,120)&&!ids.has(e.id)&&texto(e.at,40)&&Number.isFinite(Date.parse(e.at)))
  const campos=e.anula?'anula,at,by,id,motivo,op':'at,by,cantidad,documento,id,op'
  exigir(Object.keys(e).sort().join(',')===campos)
  ids.add(e.id)
  const o=prev.production86?.find(o=>o.id===e.op)
  exigir(o?.closed&&(o.bom87?.units||o.lote104?.cantidad))
  const r=despacho103({...prev,despachos103:todos.slice(0,i)},o)
  if(e.anula){
   exigir(perfil==='admin',403)
   exigir(texto(e.motivo,200)&&r.salidas.some(x=>x.id===e.anula)&&e.cantidad===undefined)
  }else{
   exigir(typeof e.documento==='string'&&e.documento.length<=100)
   try{validarDespacho(r.cantidad,r.despachadas,e.cantidad,r.listas)}catch{exigir(false)}
  }
 }
 for(const id of new Set(todos.map(e=>e.op))){
  const op=d.production86.find(o=>o.id===id)
  exigir(op)
  const r=despacho103(d,op)
  if(r.salidas.length)exigir(op.closed&&r.salidas.reduce((n,x)=>n+x.cantidad,0)<=r.listas,409)
 }
}
