// Solo compilación. Las dos huellas fijan la consulta revisada y el resultado del importador.
// Si cambia el inventario no se atribuyen equivalencias al libro anterior.
import {createHash} from 'node:crypto'
import {ensayar106} from './ensayo106'
import {alias107} from './integral107'
import {canon} from '../web/lotes'
import {diciembre107} from '../web/diciembre107'

const firma=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const consultas='2de68dc352bb4e01327f481c2c8a558b730c86a94b7311fcd5e9b1e13a476b2b'
const diciembre='1b34c6ad3ad64b77d0e87b8dae47bbbc8a452dbabf992931b5948109fc2a8bad'
// Solo conserva la grafía ya registrada. La unidad de consumo y el factor se siguen contrastando.
export function unidad116(actual,propuesta){
 return actual==='galón'&&propuesta==='galon'?actual:propuesta
}
export function proyectar116(materiales,stock){
 const porId=new Map<string,any>(materiales.map(m=>[m.id,m]))
 const filas=stock.map(s=>{
  const m=porId.get(s.material_id),material=canon(m.nombre.trim()),k=alias107(material)
  const par=/^par corredera telescopica (10|12|14|16|18|20)'$/.exec(k)
  const tipo=k.startsWith('vidrio 6mm ')?'vidrio':k==='acrilico 6mm'?'acrilico':
   /^(canaleta led|zocalo l |angulos l aluminio)/.test(k)?'perfil':m.tipo
  const hoja=par?'ACCESORIOS':tipo==='perfil'?'ALUMNIOS PERFILES':['vidrio','acrilico'].includes(tipo)?'VIDRIOS':null
  const tubo=k==='tubo aluminio colgador corrugado'
  const separar=tubo&&Math.abs(s.cantidad-201.72)<1e-8
  return {materialId:m.id,material,tipo,unidad:par?'par':alias107(m.unidad_compra),color:s.color,
   cantidad:separar?8.92:s.cantidad,hoja,fila:par?44+(Number(par[1])-10)/2:null,separar}
 })
 const huella=f=>firma(f.map(x=>JSON.stringify([alias107(x.material),alias107(x.color||''),x.cantidad,x.tipo,x.unidad])).sort())
 if(filas.length!==101||new Set(filas.map(x=>alias107(x.material))).size!==101||huella(filas)!==diciembre)return null
 return {
  imports:[{id:'diciembre116',fingerprint:diciembre107,filas}],
  pendingLengths:filas.filter(f=>f.separar).flatMap(f=>[{mid:f.materialId,l:67000,n:2},{mid:f.materialId,l:58800,n:1}]),
  mats:filas.map(f=>{
   const anterior=porId.get(f.materialId)
   const unidad=unidad116(anterior.unidad_compra,f.unidad)
   return {id:f.materialId,nombre:f.material,tipo:f.tipo,unidadCompra:unidad,unidadConsumo:unidad,factorConversion:1,
   espesorMm:anterior.espesor_mm,merma:anterior.merma,planchaLargoMm:anterior.plancha_largo_mm,planchaAnchoMm:anterior.plancha_ancho_mm,
   stock:[{cantidad:f.cantidad,color:f.color,actualizadoEn:'2026-12-22'}]}})
 }
}

export async function ensayo116(origen){
 let usado=false,excel=false,grafias=0,conFicha=0
 const piloto={mats:[{id:crypto.randomUUID(),tipo:'melamina',nombre:'Control '+crypto.randomUUID(),unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{cantidad:1,actualizadoEn:'2026-12-22'}]}],orders:[],tools:[],docs:[],pieces:[],imports:[],moves:[],cutLog:[],pendingLengths:[],sample:false}
 const r=await ensayar106({batch:async(q,modo)=>{
  if(usado||modo!=='read'||firma(q)!==consultas)throw Error('Lote no autorizado')
  usado=true
  const copia=await origen.batch(q,'read')
  const datos=proyectar116(copia[2].rows,copia[3].rows)
  if(datos){
   grafias=datos.mats.filter(m=>m.unidadCompra==='galón').length
   conFicha=datos.mats.filter(m=>m.espesorMm!=null||m.merma||m.planchaLargoMm!=null||m.planchaAnchoMm!=null).length
   Object.assign(piloto,datos);excel=true}
  return copia
 }},piloto,1)
 const {hora,origen:conteos,tablas,migraciones,circuito,reversion,coincidentes,conflictos,iguales,aislados,reglas,altas,saldos}=r
 return {hora,origen:conteos,tablas,migraciones,circuito,reversion,excel,
  conciliacion:excel?{coincidentes,conflictos,iguales,aislados,reglas,altas,saldos,grafias,conFicha,motivos:r.motivos}:null}
}
