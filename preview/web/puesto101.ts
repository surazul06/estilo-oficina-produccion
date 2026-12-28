export const nombres101={general:'Operaciones',almacen:'Almacén',compras:'Compras',produccion:'Producción',planta:'Planta',gerencia:'Gerencia',consulta:'Consulta'}
export function vistas101(area){
 const opciones={admin:['general','almacen','compras','produccion','planta','gerencia'],editor:['produccion','almacen','compras','planta','general'],almacen:['almacen','compras','produccion','general'],planta:['planta'],consulta:['consulta']}
 return Object.hasOwn(opciones,area)?opciones[area]:['consulta']
}
export function elegir101(area,valor){
 const vs=vistas101(area)
 return vs.includes(valor)?valor:vs[0]
}
export function prioridades101(puesto,avisos,id){
 const grupos={almacen:['almacen'],compras:['compras'],produccion:['almacen','planificacion','planta'],planta:['planta']}
 const seen=new Set()
 const propio=x=>!!id&&x.persona===id
 return avisos.filter(x=>!grupos[puesto]||grupos[puesto].includes(x.area))
 .sort((a,b)=>Number(propio(b))-Number(propio(a)))
 .filter(x=>!seen.has(x.to)&&seen.add(x.to))
}
export function saldo101(actual,res,op,valor){
 if(valor===''||!Number.isFinite(+valor)||+valor<0)return null
 const fisico=op==='Conteo manual'?+valor:+(actual+(op==='Salida'?-1:1)*Number(valor)).toFixed(3)
 return {fisico,libre:+(fisico-res).toFixed(4)}
}
