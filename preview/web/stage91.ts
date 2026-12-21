import {normalizarTexto as norm} from '../../src/domain/texto'

// Rehearsal of the material and stock projection. Never connects to a database.
const types=new Set(['tablero','tubo','perfil','vidrio','acrilico','accesorio','pintura','herramienta','insumo','embalaje','electrico','otro'])
export function stage(d,extended=true){
 const materials=[],stock=[],issues=[],ids=new Set(),names=new Set()
 for(const m of d.mats){
  const warn=message=>issues.push({id:m.id,name:m.nombre,message})
  const type=m.tipo==='melamina'?'tablero':m.tipo
  const name=norm(m.nombre||'')
  const start=issues.length
  if(!m.id||ids.has(m.id)||!name||names.has(name))warn('Nombre o identificador ausente o repetido')
  names.add(name);ids.add(m.id)
  if(!types.has(type)||(!extended&&['perfil','vidrio','acrilico'].includes(type)))warn('Tipo pendiente de homologación · '+m.tipo)
  if(!m.unidadCompra||!m.unidadConsumo||!Number.isFinite(m.factorConversion)||m.factorConversion<=0||
   !Number.isFinite(m.merma??0)||(m.merma??0)<0||m.merma>1)warn('Revisar unidad, conversión o merma')
  if(m.tipo==='melamina'&&m.unidadCompra!=='plancha')warn('Verificar conteo por planchas')
  const colors=new Set()
  for(const s of m.stock){
   const c=norm(s.color||'')
   if(colors.has(c)||!Number.isFinite(s.cantidad)||s.cantidad<0||!Number.isFinite(Date.parse(s.actualizadoEn)))warn('Color duplicado, fecha o cantidad inválida')
   colors.add(c)
  }
  if(start!==issues.length)continue
  materials.push({id:m.id,nombre:m.nombre,tipo:type,ubicacion:m.ubicacion??null,unidad_compra:m.unidadCompra,unidad_consumo:m.unidadConsumo,factor_conversion:m.factorConversion,merma:m.merma??0,espesor_mm:m.espesorMm??null,plancha_largo_mm:m.planchaLargoMm??null,plancha_ancho_mm:m.planchaAnchoMm??null})
  for(const s of m.stock)stock.push({material_id:m.id,color:s.color||null,cantidad:s.cantidad,actualizado_en:s.actualizadoEn})
 }
 return {materials,stock,issues}
}
