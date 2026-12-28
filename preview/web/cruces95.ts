import {normalizarTexto} from '../../src/domain/texto'
export function cruces95(d){
 const key=(mid,color)=>JSON.stringify([mid,normalizarTexto(color||'')])
 const saldos=new Map(),anteriores=new Map(),hallazgos=[]
 for(const m of d.mats)for(const s of m.stock)saldos.set(key(m.id,s.color),s.cantidad)
 for(const x of d.moves||[]){
  const k=key(x.mid,x.color),primero=!anteriores.has(k)
  const esperado=primero?saldos.get(k)??null:anteriores.get(k)
  if(esperado!==x.after&&!(Number.isFinite(esperado)&&Number.isFinite(x.after)&&Math.abs(esperado-x.after)<1e-6)){
   hallazgos.push({mid:x.mid,nombre:x.name||x.mid,color:x.color,esperado,registrado:x.after,primero})
  }
  anteriores.set(k,x.before??null)
 }
 return hallazgos
}
