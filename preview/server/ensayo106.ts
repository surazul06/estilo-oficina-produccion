// Exclusivo del proceso de compilación. El origen solo admite un lote de SELECT.
import {alias107,evidencia107,circuito107} from './integral107'
import {createClient} from '@libsql/client'
import {createHash} from 'node:crypto'
import {migraciones} from './runtime92'
import {almacen96,control96} from './pilot96'
import {normalizarTexto as norm} from '../../src/domain/texto'

const tablas='usuario archivo material stock modelo version_modelo pieza accesorio_modelo proyecto item_proyecto cambio_estado_item checklist_norma punto_checklist revision optimizado avance_item avance_estacion despacho proveedor pedido linea_pedido cotizacion compra recepcion pago comprobante comprobante_compra'.split(' ')
const proyectadas='material stock modelo version_modelo pieza accesorio_modelo proyecto item_proyecto avance_estacion despacho proveedor pedido linea_pedido cotizacion compra recepcion pago comprobante comprobante_compra'.split(' ')
function validar(ok,etapa){if(!ok)throw Error(etapa)}
export async function memoria106(){
 const c=createClient({url:':memory:'})
 for(const sql of migraciones())await c.executeMultiple(sql)
 await c.execute('PRAGMA foreign_keys=ON')
 return c
}
async function leerOficial(fuente,c){
 // Lista cerrada. Nunca seleccionar datos de acceso, archivos físicos o contactos.
 const consultas=[
  "SELECT id,rol FROM usuario",
  "SELECT id FROM archivo",
  "SELECT id,nombre,tipo,espesor_mm,unidad_compra,unidad_consumo,factor_conversion,merma,plancha_largo_mm,plancha_ancho_mm,imagen_archivo_id,'prueba-' || id AS ubicacion FROM material",
  "SELECT id,material_id,color,cantidad,actualizado_en FROM stock",
  "SELECT id,codigo,nombre,nivel,categoria,imagen_archivo_id FROM modelo",
  "SELECT id,modelo_id,numero,estado,'prueba-' || id AS fuente,norma_ref,plano_archivo_id,validada_por,validada_en,'prueba-' || id AS notas FROM version_modelo",
  "SELECT id,version_modelo_id,nombre,area,material_id,cantidad_por_unidad,consumo_por_unidad,clave_color,largo_mm,ancho_mm,espesor_mm,respetar_veta,canto_l1,canto_l2,canto_a1,canto_a2,ranuras,'prueba-' || id AS notas FROM pieza",
  "SELECT id,version_modelo_id,material_id,cantidad_por_unidad,area,clave_color FROM accesorio_modelo",
  "SELECT id,'prueba-' || id AS nombre,'prueba-' || id AS cliente,'prueba-' || id AS codigo_op,fecha_inicio,fecha_despacho,norma_aplicable,estado,creado_en FROM proyecto",
  "SELECT id,proyecto_id,'prueba-' || id AS descripcion,cantidad,version_modelo_id,version_congelada_id,estado,revision,colores,archivo_fuente_id,pagina_fuente,imagen_archivo_id,ficha_archivo_id,codigo,material,tubo,medida FROM item_proyecto",
  "SELECT id,item_id,desde,hacia,usuario_id,'prueba-' || id AS motivo,creado_en FROM cambio_estado_item",
  "SELECT id,norma,version,vigente FROM checklist_norma",
  "SELECT id,checklist_id,clave,texto,orden FROM punto_checklist",
  "SELECT id,item_id,numero_revision,usuario_id,resultado,'prueba-' || id AS observaciones,puntos_marcados,creado_en,checklist_version FROM revision",
  "SELECT id,proyecto_id,material_id,color,cantidad,archivo_id,registrado_por,registrado_en FROM optimizado",
  "SELECT id,item_id,area,estado,horas_estimadas,actualizado_por,actualizado_en,terminadas FROM avance_item",
  "SELECT id,item_id,area,estacion,terminadas,actualizado_por,actualizado_en FROM avance_estacion",
  "SELECT id,item_id,cantidad,'prueba-' || id AS documento,'prueba-' || id AS nota,fecha,registrado_por,anulado_en,anulado_por,creado_en FROM despacho",
  "SELECT id,'prueba-' || id AS nombre,'prueba-' || id AS nombre_normalizado,NULL AS contacto,NULL AS telefono,NULL AS enlace,'prueba-' || id AS nota,creado_en FROM proveedor",
  "SELECT id,solicitado_por,rol_solicitante,proyecto_id,item_id,'prueba-' || id AS nota,creado_en,anulado_en,anulado_por FROM pedido",
  "SELECT id,pedido_id,material_id,color,cantidad,'prueba-' || id AS nota,anulado_en,anulado_por FROM linea_pedido",
  "SELECT id,linea_id,proveedor_id,precio_unitario,incluye_igv,cantidad_disponible,plazo_dias,'prueba-' || id AS referencia,fecha,registrado_por,anulada_en,anulada_por,creado_en FROM cotizacion",
  "SELECT id,linea_id,proveedor_id,cantidad,precio_unitario,incluye_igv,fecha,registrado_por,creado_en,anulada_en,anulada_por FROM compra",
  "SELECT id,compra_id,cantidad,fecha,registrado_por,anulada_en,anulada_por,creado_en FROM recepcion",
  "SELECT id,compra_id,monto,fecha,medio,'prueba-' || id AS nota,registrado_por,anulado_en,anulado_por,creado_en FROM pago",
  "SELECT id,tipo,'prueba-' || id AS numero,'prueba-' || id AS numero_normalizado,proveedor_id,monto,fecha,archivo_id,estado,subido_por,controlado_por,controlado_en,anulado_en,anulado_por,creado_en FROM comprobante",
  "SELECT comprobante_id,compra_id FROM comprobante_compra"
 ]
 const hora=new Date().toISOString()
 const copia=await fuente.batch(consultas,'read')
 validar(copia.length===tablas.length,'lectura incompleta')
 // Generar localmente las columnas obligatorias excluidas en el origen.
 copia[0]={rows:copia[0].rows.map(({id,rol},i)=>({id,rol,nombre:'Prueba',correo:'prueba-'+i+'@example.invalid',correo_verificado:0,creado_en:1,actualizado_en:1}))}
 copia[1]={rows:copia[1].rows.map(({id},i)=>({id,tipo:'image/png',clave:'copia/'+i,nombre_original:'adjunto',tamano_bytes:1,creado_en:1}))}
 return {hora,copia}
}
async function insertar(db,t,filas){
 for(let i=0;i<filas.length;i+=100){
  const columnas=Object.keys(filas[i])
  validar(columnas.every(k=>/^[a-z_0-9]+$/.test(k)),'columnas')
  const sql='INSERT INTO '+t+' ('+columnas.join(',')+') SELECT '+columnas.map(k=>"json_extract(value,'$."+k+"')").join(',')+' FROM json_each(?)'
  await db.execute({sql,args:[JSON.stringify(filas.slice(i,i+100))]})
 }
}
async function verificar(db){
 validar(!(await db.execute('PRAGMA foreign_key_check')).rows.length,'referencias')
 validar((await db.execute('PRAGMA quick_check')).rows[0][0]==='ok','integridad')
}
async function huella(db){
 const h=createHash('sha256')
 for(const t of tablas)h.update(t).update(JSON.stringify((await db.execute('SELECT * FROM '+t+' ORDER BY rowid')).rows))
 return h.digest('hex')
}
const clave=s=>norm(s||'').replace(/\s+/g,' ')
const variante=s=>JSON.stringify([s.material_id,clave(s.color)])
const campos=['tipo','unidad_compra','unidad_consumo','factor_conversion','espesor_mm','plancha_largo_mm','plancha_ancho_mm','merma']
export async function ensayar106(fuente,piloto,revision){
 const db=await memoria106()
 try{
  const {hora,copia}=await leerOficial(fuente,db)
  const origen=Object.fromEntries(tablas.map((t,i)=>[t,copia[i].rows.length]))
  await db.execute('PRAGMA foreign_keys=OFF')
  for(const [i,t] of tablas.entries()){
   await insertar(db,t,copia[i].rows)
   validar((await db.execute('SELECT count(*) FROM '+t)).rows[0][0]===origen[t],'copia')
  }
  await db.execute('PRAGMA foreign_keys=ON')
  await verificar(db)
  const antes=await huella(db)
  // Reconstruir el modelo del piloto en tablas auxiliares de esta misma copia.
  await db.execute('CREATE TABLE eo95_control(id INTEGER PRIMARY KEY,revision INTEGER)')
  await db.execute({sql:'INSERT INTO eo95_control VALUES(1,?)',args:[revision]})
  await almacen96(db).guardar94(piloto,null,revision,'ensayo',hora)
  const control=await control96(db)
  const tx=await db.transaction('write')
  const revisar:{material:string,campos:string[]}[]=[]
  const motivos:Record<string,number>={}
  function observar(material,campos){
   revisar.push({material,campos})
   for(const k of campos)motivos[k]=(motivos[k]||0)+1
  }
  const reglas={vidrio:0,acrilico:0,perfil:0,par:0,alias:0}
  const ajustes:{material:string,regla:string}[]=[]
  const cifras={reglas,ajustes,circuito:false,aislados:0,revisar,motivos,altas:0,saldos:0,coincidentes:0,iguales:0,conflictos:0,materialesEnConflicto:0,saldosEnConflicto:0,omitidos:0,operaciones:0}
  try{
   const filas=async t=>(await tx.execute('SELECT * FROM '+t)).rows
   const catalogo=await filas('material'),stock=await filas('stock'),mapa=new Map()
   const nuevas=[],saldos=await filas('rc96_stock'),usados=new Set()
   const pilotoMats=await filas('rc96_material')
   const repetido=m=>pilotoMats.filter(p=>alias107(p.nombre)===alias107(m.nombre)).length>1
   for(const m of pilotoMats){
    if(repetido(m)){observar(m.nombre,['ambiguo']);cifras.materialesEnConflicto++;continue}
    const candidatos=catalogo.filter(x=>x.id===m.id||alias107(x.nombre)===alias107(m.nombre))
    if(!candidatos.length){nuevas.push(m);mapa.set(m.id,m.id);continue}
    const x=candidatos[0]
    const diferencias=candidatos.length!==1?['ambiguo']:['nombre',...campos].filter(k=>k==='nombre'?clave(m.nombre)!==clave(x.nombre):m[k]!==x[k])
    if(usados.has(x.id)){observar(m.nombre,['ambiguo']);cifras.materialesEnConflicto++;continue}
    const alias=diferencias.includes('nombre')&&alias107(x.nombre)===alias107(m.nombre)
    const resto=diferencias.filter(k=>!(alias&&k==='nombre'))
    const regla=evidencia107(piloto,m,x,stock,saldos)
    const valida=regla&&(regla==='par'?resto.join()==='unidad_compra,unidad_consumo':resto.join()==='tipo')
    if(resto.length&&!valida){
     observar(m.nombre,diferencias)
     cifras.materialesEnConflicto++;continue
    }
    usados.add(x.id)
    if(alias||valida){
     const cambio=await tx.execute({sql:'UPDATE material SET nombre=?,tipo=?,unidad_compra=?,unidad_consumo=? WHERE id=?',args:[m.nombre,m.tipo,m.unidad_compra,m.unidad_consumo,x.id]})
     validar(cambio.rowsAffected===1,'equivalencia')
     if(alias)reglas.alias++
     if(valida)reglas[regla]++
     ajustes.push({material:m.nombre,regla:[alias?'nombre':null,valida?regla:null].filter(Boolean).join(' · ')})
    }
    mapa.set(m.id,x.id);cifras.coincidentes++
   }
   await insertar(tx,'material',nuevas)
   cifras.altas=nuevas.length
   const altas=[]
   const nombres=new Map((await filas('rc96_material')).map(m=>[m.id,m.nombre]))
   for(const s of saldos){
    if(!mapa.has(s.material_id)){cifras.omitidos++;continue}
    const fila={...s,material_id:mapa.get(s.material_id)}
    const misma=stock.filter(x=>variante(x)===variante(fila))
    if(!misma.length)altas.push(fila)
    else if(misma.length===1&&misma[0].cantidad===fila.cantidad)cifras.iguales++
    else if(misma.length===1&&clave(nombres.get(s.material_id))==='tubo aluminio colgador corrugado'&&
      piloto.pendingLengths?.some(p=>p.mid===s.material_id)&&
      Math.abs(misma[0].cantidad-fila.cantidad-piloto.pendingLengths.filter(p=>p.mid===s.material_id).reduce((n,p)=>n+p.l*p.n/1000,0))<1e-6){
     // Registrar la discrepancia sin sobreescribir la existencia oficial ni sumar los largos.
     cifras.aislados++
     ajustes.push({material:nombres.get(s.material_id),regla:'saldo separado hasta medir'})
    }
    else {
     observar(nombres.get(s.material_id)+(s.color?' · '+s.color:''),[misma.length>1?'variante':'cantidad'])
     cifras.saldosEnConflicto++
    }
   }
   await insertar(tx,'stock',altas)
   cifras.saldos=altas.length
   cifras.conflictos=cifras.materialesEnConflicto+cifras.saldosEnConflicto
   // Sin correspondencia unívoca no se vinculan los documentos a otro material.
   if(!cifras.conflictos){
    if(control.conteo.pedido||control.conteo.compra||control.conteo.comprobante||control.conteo.despacho)
     await insertar(tx,'usuario',await filas('rc96_usuario'))
    for(const tabla of proyectadas.slice(2)){
     const registros=await filas('rc96_'+tabla)
     for(const x of registros)if(x.material_id!=null)x.material_id=mapa.get(x.material_id)
     await insertar(tx,tabla,registros)
     cifras.operaciones+=registros.length
    }
   }
   validar((await filas('material')).length===origen.material+cifras.altas,'materiales')
   validar((await filas('stock')).length===origen.stock+cifras.saldos,'saldos')
   validar(cifras.altas+cifras.coincidentes+cifras.materialesEnConflicto===pilotoMats.length,'catálogo')
   validar(cifras.iguales+cifras.aislados+cifras.omitidos+cifras.saldos+cifras.saldosEnConflicto===saldos.length,'variantes')
   for(const t of proyectadas.slice(2))validar((await filas(t)).length===origen[t]+(cifras.conflictos?0:(await filas('rc96_'+t)).length),'documentos')
   cifras.circuito=await circuito107(tx)
   await verificar(tx)
  }finally{await tx.rollback()}
  validar(await huella(db)===antes,'reversión')
  await verificar(db)
  return {hora,revision,origen,...cifras,tablas:tablas.length,migraciones:migraciones().length,extensiones:Object.keys(control.extensiones).length,reversion:true}
 }finally{db.close()}
}
