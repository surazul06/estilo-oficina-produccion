import {normalizarTexto} from '../../src/domain/texto'
export const clean=s=>String(s??'').trim().replace(/\s+/g,' ')
export const identity=s=>normalizarTexto(clean(s)).replace(/(\d(?:\s*(?:mm|cm|m))?)\s*[x×]\s*(?=\d)/g,'$1×').replace(/(\d)\s+(mm|cm|m)\b/g,'$1$2')
export const unitKey=u=>({unidades:'unidad',und:'unidad',uds:'unidad',planchas:'plancha',metros:'m',metro:'m',pares:'par',cajas:'caja',piezas:'pieza'}[identity(u)]||identity(u))
export function compareLoads(current,previous){
 const index=rows=>{
  const map=new Map()
  for(const f of rows){
   const key=JSON.stringify([identity(f.material),identity(f.color)])
   map.set(key,[...(map.get(key)||[]),f])
  }
  return map
 }
 const a=index(previous),b=index(current)
 return [...new Set([...b.keys(),...a.keys()])].map(key=>{
  const left=a.get(key)||[],right=b.get(key)||[],x=left[0],y=right[0]
  const status=left.length>1||right.length>1?'Duplicado':!x?'Nueva':!y?'Ausente':unitKey(x.unidad)!==unitKey(y.unidad)?'Unidad distinta':x.cantidad!==y.cantidad?'Cambio':'Igual'
  return {x,y,status}
 })
}
export const hasPic=m=>!!(m.archivoId||m.imagenUrl)
export const photoState=m=>hasPic(m)?m.photo?.state||'Referencial':'Sin imagen'
export function assignPhotos(d,changes,actor){
 const checked=changes.map(({before,image})=>{
  const m=d.mats.find(x=>x.id===before.id)
  if(!m||m.nombre!==before.nombre||m.archivoId!==before.archivoId||m.imagenUrl!==before.imagenUrl||m.photo?.at!==before.photo?.at)throw Error('Una ficha cambió. Vuelve a revisar la selección.')
  if(image?hasPic(m)||!image.archivoId:photoState(m)!=='Referencial')throw Error('Revisa las fotos seleccionadas.')
  return {m,image}
 })
 const at=new Date().toISOString()
 for(const {m,image} of checked){
  if(image)m.archivoId=image.archivoId
  m.photo={...(image?{source:image.source,page:image.page,provider:image.provider,from:image.from}:m.photo),state:image?'Referencial':'Verificada',by:actor,at}
  logChange(d,m,m.photo.state+' · '+(m.photo.source||'Foto'),actor)
 }
}
export function logChange(d,m,text,by){
 ;(d.activity83??=[]).unshift({mid:m.id,name:m.nombre,text,by,at:new Date().toISOString()})
}
