import {cantidades102,conciliar102} from './conciliar102'
import {drizzle} from 'drizzle-orm/libsql/web'
import {crearApp} from '../../src/api/app'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {stage} from '../web/stage91'
import {area103} from './despacho103'
import {ESTACIONES} from '../../src/domain/estaciones'
import {replay} from './plant89.mjs'

const fecha=x=>x?Date.parse(x):0
const verificar=x=>{if(!x)throw Error('No coincide la réplica')}
const serie=(...valores)=>JSON.stringify(valores)
const tablas=['material','stock','modelo','version_modelo','pieza','accesorio_modelo','proyecto','item_proyecto','avance_estacion','despacho','pedido','linea_pedido','proveedor','cotizacion','compra','recepcion','pago','comprobante','comprobante_compra','usuario']
// Only called with a new, disposable client. No URL, environment or user SQL.
export async function ensayar(origen,d,exportar?: (consulta:any,api:any)=>Promise<void>){
 let cliente=origen.$client
 const consulta=async(sql,args=[])=>(await cliente.execute({sql,args})).rows
 const insertar=(tabla,fila)=>consulta('INSERT INTO '+tabla+' ('+Object.keys(fila).join(',')+') VALUES ('+Object.keys(fila).map(()=>'?').join(',')+')',Object.values(fila).map(x=>x??null))
 const datos=stage(d,true),productos=d.products87||[],ops=d.production86||[],pedidos=d.orders||[]
 verificar(!datos.issues.length&&d.mats.length&&d.sample===false)
 const tareas=replay(d).tasks,actor='operador-rc',avisos=new Set<string>()
 const materiales=new Map(d.mats.map(m=>[m.id,m] as const))
 const area=area103
 const conteos=async()=>{
  const [fila]=await consulta('SELECT '+tablas.map(t=>'(SELECT count(*) FROM '+t+') AS '+t).join(','))
  return Object.fromEntries(tablas.map(t=>[t,Number(fila[t])]))
 }
 verificar((await consulta('PRAGMA foreign_keys'))[0].foreign_keys===1)
 verificar(Object.values(await conteos()).every(x=>x===0))
 cliente=await cliente.transaction('write')
 let informe
 try{
 await insertar('usuario',{id:actor,nombre:'Operador RC',correo:'rc@example.invalid',rol:'admin',creado_en:0,actualizado_en:0})
 for(const m of datos.materials){
  await insertar('material',m)
 }
 const db=drizzle(cliente) as any
 const api=(rol:import('../../src/domain/tipos').RolSesion,id=actor)=>crearApp({db,almacen:{} as any,config:{liberacionActiva:false,diasStockVigente:30,accesoAbierto:false},resolverUsuario:async()=>({id,rol})})
 const almacen=api('almacen')
 for(const s of datos.stock){
  const ruta='/api/materiales/'+encodeURIComponent(s.material_id)+'/stock'
  const res=await almacen.request(ruta,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({color:s.color,cantidad:s.cantidad})})
  verificar(res.ok)
  await consulta("UPDATE stock SET actualizado_en=? WHERE material_id=? AND color IS ?",[fecha(s.actualizado_en),s.material_id,s.color])
 }
 // Hold details without an official equivalent in a transaction-local staging table.
 await consulta('CREATE TEMP TABLE rc_detalle(modulo TEXT, posicion INTEGER, detalle TEXT NOT NULL,PRIMARY KEY(modulo,posicion))')
 let extensiones=0
 for(const [modulo,valor] of Object.entries(d)){
  if(modulo==='sample')continue
  const filas=Array.isArray(valor)?valor:[valor]
  for(const [posicion,fila] of filas.entries()){
   await insertar('rc_detalle',{modulo,posicion,detalle:JSON.stringify(fila)})
   extensiones++
  }
  const copia=await consulta('SELECT detalle FROM rc_detalle WHERE modulo=? ORDER BY posicion',[modulo])
  verificar(JSON.stringify(filas)===JSON.stringify(copia.map(x=>JSON.parse(x.detalle))))
 }
 for(const p of productos){
  const v=p.versions.at(-1)||p.draft
  await insertar('modelo',{id:p.id,codigo:p.sku,nombre:v.name,categoria:v.family})
  for(const version of p.versions){
   const vid=serie(p.id,version.rev)
   await insertar('version_modelo',{id:vid,modelo_id:p.id,numero:version.rev,notas:version.notes})
   for(const [i,l] of version.lines.entries()){
    const m=materiales.get(l.mid)
    verificar(m&&version.base>0)
    const campos={id:serie(vid,i),version_modelo_id:vid,material_id:l.mid,area:area(m)}
    const consumo=l.qty/version.base
    if(m.tipo==='accesorio')await insertar('accesorio_modelo',{...campos,cantidad_por_unidad:consumo})
    else await insertar('pieza',{...campos,nombre:m.nombre,consumo_por_unidad:consumo,largo_mm:l.length,ancho_mm:l.width})
   }
  }
 }
 if(productos.length)avisos.add('Las fichas importadas quedan en borrador. Confirmar áreas, rendimientos y aprobación técnica.')
 for(const o of ops){
  const ref=o.bom87
  if(!ref&&!o.lote104)avisos.add('Hay OP antiguas sin lote. La unidad técnica de la réplica no autoriza despachos.')
  const vinculo=d.projects94?.find(x=>x.id===o.projectId94)
  await insertar('proyecto',{id:o.id,nombre:o.project,cliente:vinculo?.cliente||'Pendiente de identificar',codigo_op:o.code,norma_aplicable:vinculo?.normaAplicable||'Pendiente',creado_en:fecha(o.at),fecha_despacho:o.due?fecha(o.due):null})
  await insertar('item_proyecto',{id:o.id,proyecto_id:o.id,descripcion:o.product,cantidad:ref?.units??o.lote104?.cantidad??1,version_modelo_id:ref?serie(ref.productId,ref.rev):null})
  for(const l of o.lines)verificar(materiales.has(l.mid))
 }
 if(ops.length)avisos.add('Confirmar cliente, norma, lotes manuales y correspondencia de proyectos antes de liberar OP.')
 const avances=new Map()
 for(const t of tareas.filter(t=>t.state!=='Anulada')){
  const o=ops.find(x=>x.id===t.op)
  const areas=new Set<keyof typeof ESTACIONES>(o.lines.map(l=>area(materiales.get(l.mid))))
  const nombre=norm(t.station)
  const estacion=nombre.split(' ')[0]
  const candidatas=[...areas].filter(a=>(nombre===estacion||nombre===estacion+' '+a)&&ESTACIONES[a].some(e=>e===estacion))
  if(candidatas.length!==1){avisos.add('Hay estaciones sin área inequívoca. Se mantienen en la programación de la candidata.');continue}
  const id=serie(o.id,candidatas[0],estacion)
  const a=avances.get(id)||{id,item_id:o.id,area:candidatas[0],estacion,terminadas:0,actualizado_en:fecha(o.at)}
  a.terminadas+=t.units
  avances.set(id,a)
 }
 for(const a of avances.values())await insertar('avance_estacion',a)
 const despachos=d.despachos103||[]
 const anulaciones=new Map<string,any>(despachos.filter(x=>x.anula).map(x=>[x.anula,x]))
 for(const x of despachos.filter(x=>!x.anula)){
  const anula=anulaciones.get(x.id)
  await insertar('despacho',{id:x.id,item_id:x.op,cantidad:x.cantidad,documento:x.documento||null,nota:'Piloto · '+x.by,fecha:fecha(x.at),creado_en:fecha(x.at),registrado_por:actor,anulado_en:anula?fecha(anula.at):null,anulado_por:anula?actor:null})
 }
 const proveedores=new Set()
 async function proveedor(nombre,info={} as any){
  const id=norm(nombre)
  verificar(id)
  if(!proveedores.has(id)){
   await insertar('proveedor',{id,nombre,nombre_normalizado:id,contacto:info.contacto,telefono:info.telefono,nota:info.nota,creado_en:fecha(info.at)})
   proveedores.add(id)
  }
  return id
 }
 for(const p of d.suppliers85||[])await proveedor(p.nombre,p)
 const comun=x=>({id:x.id,fecha:fecha(x.fecha),registrado_por:actor,creado_en:fecha(x.fecha)})
 for(const p of pedidos){
  const op=p.productionId||ops.find(o=>o.code===p.op)?.id
  if(p.proyectoId&&!op)avisos.add('Hay pedidos con proyecto externo por vincular.')
  await insertar('pedido',{id:p.id,solicitado_por:actor,rol_solicitante:'almacen',proyecto_id:op,item_id:op,nota:p.nota,creado_en:fecha(p.creadoEn),anulado_en:p.cancelado?fecha(p.creadoEn):null})
  for(const l of p.lineas){
   await insertar('linea_pedido',{id:l.id,pedido_id:p.id,material_id:l.materialId,color:l.color,cantidad:l.cantidad})
   for(const q of l.cotizaciones||[])await insertar('cotizacion',{...comun(q),linea_id:l.id,proveedor_id:await proveedor(q.proveedor),precio_unitario:q.precioUnitario,incluye_igv:+!!q.incluyeIgv,cantidad_disponible:q.cantidadDisponible,plazo_dias:q.plazoDias,referencia:q.referencia})
   for(const k of l.compras||[]){
    await insertar('compra',{...comun(k),linea_id:l.id,proveedor_id:await proveedor(k.proveedor),precio_unitario:k.precioUnitario,incluye_igv:+!!k.incluyeIgv,cantidad:k.cantidad,anulada_en:k.anulada?fecha(k.fecha):null})
    for(const r of k.recepciones||[])await insertar('recepcion',{...comun(r),compra_id:k.id,cantidad:r.cantidad,anulada_en:r.anulada?fecha(r.fecha):null})
    for(const x of k.pagos||[])await insertar('pago',{...comun(x),compra_id:k.id,monto:x.monto,medio:x.medio,nota:x.nota})
   }
  }
 }
 for(const f of d.docs||[]){
  await insertar('comprobante',{id:f.id,tipo:f.tipo,numero:f.numero,numero_normalizado:norm(f.numero),proveedor_id:await proveedor(f.proveedor),monto:f.monto,fecha:fecha(f.fecha),estado:f.estado,subido_por:actor,creado_en:fecha(f.fecha)})
  for(const id of f.compraIds)await insertar('comprobante_compra',{comprobante_id:f.id,compra_id:id})
 }
 verificar(!(await consulta('PRAGMA foreign_key_check')).length)
 const app=api('visor')
 const rutas=[]
 for(const [ruta,origen] of [['materiales',d.mats],['modelos',productos],['proyectos',ops],['pedidos',pedidos]] as const){
  const res=await app.request('/api/'+ruta)
  verificar(res.ok)
  const filas=await res.json()
  const ids=new Set(filas.map(x=>x.id))
  verificar(filas.length===origen.length&&origen.every(x=>ids.has(x.id)))
  if(ruta==='materiales')for(const fila of filas){
   const m=materiales.get(fila.id) as any
   verificar(fila.unidadCompra===m.unidadCompra&&fila.stock.length===m.stock.length)
   for(const s of m.stock)verificar(fila.stock.some(x=>(x.color||'')===(s.color||'')&&x.cantidad===s.cantidad))
  }
  if(ruta==='pedidos')conciliar102(pedidos,filas,await consulta(cantidades102))
  rutas.push(filas.length)
 }
 for(const id of new Set(despachos.map(x=>x.op))){
  const respuesta=await app.request('/api/items/'+encodeURIComponent(String(id))+'/despachos')
  verificar(respuesta.ok)
  const salida=await respuesta.json()
  const eventos=despachos.filter(x=>x.op===id&&!x.anula)
  verificar(salida.despachos.length===eventos.length&&eventos.every(x=>salida.despachos.some(y=>y.id===x.id&&y.cantidad===x.cantidad&&y.anulado===anulaciones.has(x.id))))
  verificar(salida.resumen.despachadas===eventos.reduce((n,x)=>n+(anulaciones.has(x.id)?0:x.cantidad),0))
 }
 verificar((await app.request('/api/materiales',{method:'POST'})).status===403)
 if(exportar)await exportar(consulta,api)
 informe={rutas,extensiones,conteo:await conteos(),avisos:[...avisos],turnos:tareas.length,extras:{Herramientas:d.tools?.length||0,Reservas:d.reservas?.length||0,Piezas:d.pieces?.length||0,Eventos:d.plant89?.length||0,Costeos:d.costs88?.length||0}}
 }finally{
  await cliente.rollback()
  cliente=origen.$client
 }
 verificar(Object.values(await conteos()).every(x=>x===0))
 verificar(!(await consulta("SELECT name FROM sqlite_temp_master WHERE name='rc_detalle'")).length)
 return {...informe,reversion:true}
}
