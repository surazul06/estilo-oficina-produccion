import {normalizarTexto as norm} from '../../src/domain/texto'
import {canon} from '../web/lotes'
import {diciembre107} from '../web/diciembre107'

export const alias107=s=>norm(canon(s.trim())).replace(/\s+/g,' ')
export function evidencia107(d,m,x,stock,saldos){
 const b=d.imports.find(b=>!b.undone&&b.fingerprint===diciembre107)
 const f=b?.filas?.find(f=>f.materialId===m.id&&norm(f.material)===norm(m.nombre)&&f.unidad===m.unidad_compra&&f.tipo===m.tipo)
 if(!f||m.factor_conversion!==1||m.unidad_compra!==m.unidad_consumo)return
 const a=stock.filter(s=>s.material_id===x.id),p=saldos.filter(s=>s.material_id===m.id)
 if(!a.length||a.length!==p.length||!p.every(s=>a.filter(t=>t.color===s.color&&s.cantidad===t.cantidad).length===1))return
 const nombre=norm(m.nombre)
 if(x.tipo==='otro'){
  if(f.hoja==='VIDRIOS'&&m.tipo==='vidrio'&&/^vidrio 6mm /.test(nombre))return 'vidrio'
  if(f.hoja==='VIDRIOS'&&m.tipo==='acrilico'&&nombre==='acrilico 6mm')return 'acrilico'
  if(f.hoja==='ALUMNIOS PERFILES'&&m.tipo==='perfil'&&/^(canaleta led|zocalo l |angulos l aluminio)/.test(nombre))return 'perfil'
 }
 if(f.hoja==='ACCESORIOS'&&f.fila>=44&&f.fila<=49&&/^par corredera telescopica (10|12|14|16|18|20)'$/.test(nombre)
  &&x.tipo==='accesorio'&&x.unidad_compra==='unidad'&&x.unidad_consumo==='unidad'&&m.unidad_compra==='par'
  &&p.length===1&&p[0].cantidad===f.cantidad)return 'par'
}

// Caso de control sintético dentro de la misma transacción efímera que la copia.
export async function circuito107(tx){
 const id='control107-'+crypto.randomUUID()
 const crear=async(tabla,datos)=>{
  const campos=Object.keys(datos)
  await tx.execute({sql:'INSERT INTO '+tabla+' ('+campos.join(',')+') VALUES ('+campos.map(()=>'?').join(',')+')',args:Object.values(datos)})
 }
 const audit={id,creado_en:1},evento={...audit,fecha:1,registrado_por:id}
 await crear('usuario',{...audit,nombre:'Control',correo:id+'@example.invalid',rol:'admin',actualizado_en:1})
 await crear('material',{id,nombre:id,tipo:'accesorio',unidad_compra:'unidad',unidad_consumo:'unidad',factor_conversion:1})
 await crear('modelo',{id,codigo:id,nombre:id,categoria:'Mesa'})
 await crear('version_modelo',{id,modelo_id:id,numero:1})
 await crear('accesorio_modelo',{id,version_modelo_id:id,material_id:id,cantidad_por_unidad:2,area:'melamina'})
 await crear('proyecto',{...audit,nombre:id,cliente:id,norma_aplicable:'Prueba'})
 await crear('item_proyecto',{id,proyecto_id:id,version_modelo_id:id,descripcion:'Control',cantidad:2})
 await crear('pedido',{...audit,solicitado_por:id,rol_solicitante:'almacen',proyecto_id:id,item_id:id})
 await crear('linea_pedido',{id,pedido_id:id,material_id:id,cantidad:4})
 await crear('proveedor',{...audit,nombre:id,nombre_normalizado:id})
 await crear('compra',{...evento,linea_id:id,proveedor_id:id,cantidad:4,precio_unitario:3,incluye_igv:1})
 await crear('recepcion',{...evento,compra_id:id,cantidad:4})
 await crear('stock',{id,material_id:id,cantidad:4,actualizado_en:1})
 await crear('pago',{...evento,compra_id:id,monto:12,medio:'efectivo'})
 await crear('comprobante',{...audit,tipo:'factura',numero:id,numero_normalizado:id,proveedor_id:id,monto:12,fecha:1,subido_por:id})
 await crear('comprobante_compra',{comprobante_id:id,compra_id:id})
 await crear('avance_estacion',{id,item_id:id,area:'melamina',estacion:'corte',terminadas:2,actualizado_en:1})
 await tx.execute({sql:'UPDATE stock SET cantidad=cantidad-4 WHERE material_id=? AND cantidad>=4',args:[id]})
 await crear('despacho',{...evento,item_id:id,cantidad:2})
 const resultado=await tx.execute({sql:`SELECT 1 FROM item_proyecto i
 JOIN accesorio_modelo b ON b.version_modelo_id=i.version_modelo_id
 JOIN pedido p ON p.item_id=i.id AND p.proyecto_id=i.proyecto_id
 JOIN linea_pedido l ON l.pedido_id=p.id AND l.material_id=b.material_id
 JOIN compra c ON c.linea_id=l.id JOIN recepcion r ON r.compra_id=c.id
 JOIN stock s ON s.material_id=l.material_id JOIN pago g ON g.compra_id=c.id
 JOIN comprobante_compra cc ON cc.compra_id=c.id JOIN comprobante f ON f.id=cc.comprobante_id
 JOIN avance_estacion a ON a.item_id=i.id JOIN despacho d ON d.item_id=i.id
 WHERE i.id=? AND i.cantidad*b.cantidad_por_unidad=l.cantidad AND l.cantidad=c.cantidad
 AND r.cantidad=c.cantidad AND c.precio_unitario*c.cantidad=g.monto AND f.monto=g.monto
 AND s.cantidad=0 AND a.terminadas=i.cantidad AND d.cantidad=i.cantidad`,args:[id]})
 if(resultado.rows.length!==1)throw Error('Circuito de control incompleto')
 return true
}
