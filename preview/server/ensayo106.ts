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
 const consultas:string[]=[]
 for(const t of tablas){
  const columnas=(await c.execute('PRAGMA table_info('+t+')')).rows.map(f=>String(f.name))
  validar(columnas.length&&columnas.every(k=>/^[a-z_0-9]+$/.test(k)),'esquema')
  const campos=columnas.map(k=>{
   if(t==='usuario'&&k==='nombre')return "'Usuario de ensayo' AS nombre"
   if(t==='usuario'&&k==='correo')return "'usuario-' || row_number() OVER (ORDER BY id) || '@example.invalid' AS correo"
   if((t==='usuario'&&k==='image')||(t==='archivo'&&k==='url')||(t==='proveedor'&&['telefono','contacto','enlace'].includes(k)))return 'NULL AS '+k
   if(t==='archivo'&&k==='clave')return "'copia/' || id AS clave"
   return k
  })
  consultas.push('SELECT '+campos.join(',')+' FROM '+t)
 }
 const hora=new Date().toISOString()
 const copia=await fuente.batch(consultas,'read')
 validar(copia.length===tablas.length,'lectura incompleta')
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
