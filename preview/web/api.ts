import {validar103} from '../server/despacho103'
import {validatePlant} from '../server/plant89.mjs'
import {estimate,requirements} from './estimate88'
import {current,expand,title,updateProduct} from '../server/bom87.mjs'
import {createOP,prepare} from './coverage86'
import {team,session,storage,write} from './session81'
import {esDiseno116,llamarDiseno116} from './diseno116'
import {clean,unitKey,logChange,identity} from './quality83'
import {documentar107} from './diciembre107'
import {readGear,mergeGear} from './gear'
import {pending,quote,propose,decideOrder,receive,reverseReceipt,validateQty} from './purchasing85'
import {plan,linear,actor} from './plan'
import {relocate} from './ledger84'
import {move,reconcile} from './inventory'
import {estadoPedido,estadoLinea} from '../../src/domain/pedidos'
import {estadoPago,totalCompra,estadoInicialComprobante,redondear2} from '../../src/domain/pagos'
import {masBarata,precioConIgv} from '../../src/domain/precios'
import {esUnidadEntera} from '../../src/domain/unidades'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {pendientesDe} from '../../src/domain/pendientes'
import {leerExcelAlmacen,compararConPlataforma} from './excel'
import {parsearCsvMateriales} from '../../src/domain/csv-materiales'
import {analizarCargaStock} from '../../src/domain/carga-stock'
import {puede,puedeVerPrecios} from '../../src/domain/permisos'
import {rol,area} from './sesion'
import {urlArchivo,subirArchivo} from './subida'
export class ErrorApi extends Error{status:number;mensaje:string;constructor(status:number,mensaje:string){super(mensaje);this.name='ErrorApi';this.status=status;this.mensaje=mensaje}}
const now=()=>new Date().toISOString(),uid=()=>crypto.randomUUID(),sum=(xs,f)=>redondear2(xs.reduce((t,x)=>t+f(x),0)),eq=(x,y)=>norm(x||'')===norm(y||'')
const check=(ok,msg='Operación no disponible')=>{if(!ok)throw Error(msg)}
const allow=action=>check(puede(rol,action),'Cambia al rol autorizado para esta operación.')
function material(id,nombre,tipo,unidadCompra,cantidad?,ubicacion=null,color=null){return {id,nombre,tipo,unidadCompra,unidadConsumo:unidadCompra,unidad:unidadCompra,ubicacion,stock:cantidad==null?[]:[{color,cantidad,actualizadoEn:now()}],imagenUrl:null,merma:0,factorConversion:1}}
function stock(m,color){return m.stock.find(s=>eq(s.color,color))}
export const projects=['Ejemplo A','Ejemplo B','Ejemplo C','Ejemplo D','Ejemplo E','Ejemplo F'].map((n,i)=>({id:'p'+i,nombre:'OP-'+(248-i)+' · '+n,items:[{id:'i'+i,descripcion:['Casilleros','Escritorios','Estanterías','Mesas de reunión','Archivadores','Módulos bajos'][i]}]}))
const names={admin:'Administrador',almacen:'Almacén',planta:'Planta',compras:'Compras',coordinacion:'Coordinación',contabilidad:'Contabilidad',gerencia:'Gerencia',ventas:'Ventas',diseno:'Diseño',visor:'Visor'}
function pedido(id,proyectoId,lineas,nota='',rolSolicitante=rol){return {id,proyectoId,proyecto:projects.find(p=>p.id==proyectoId)?.nombre||null,motivo:proyectoId?'proyecto':'stock',solicitante:names[rolSolicitante],rolSolicitante,creadoEn:now(),nota,lineas:lineas.map(l=>({id:uid(),cotizaciones:[],compras:[],color:null,...l}))}}
import {key} from './session81'
export {key}
export const demo=false
import {canon,oval} from './lotes'
export function seed(sample=false){
 const mats=[{...material('oval',oval,'tubo','m'),standard:3000},material('mel','Melamina 18 mm','melamina','plancha')]
 if(sample)mats.unshift(material('a','Bisagra de cazoleta','accesorio','unidad',48,'Estante A'),material('b','Garrucha con freno','accesorio','unidad',2),material('c','Tornillo de madera','accesorio','unidad',0),material('d','Tirador metálico','accesorio','unidad',24),material('e','Cinta de embalaje','insumo','rollo',5))
 return {mats,orders:[],docs:[],moves:[],pieces:[],imports:[],cutLog:[],pendingLengths:[],tools:[],sample}
}
export function db(){return JSON.parse(storage.getItem(key)||'null')||seed(!team)}
export function totals(d){
 const {orders,mats,docs}=d,ks=[],history=[],providers=new Map()
 for(const p of orders){
 for(const l of p.lineas){
 const m=mats.find(x=>x.id==l.materialId);l.material=m.nombre;l.unidad=m.unidadCompra
 l.comprado=0;l.recibido=0
 for(const k of l.compras){
 k.recibido=k.recepciones.filter(r=>!r.anulada).reduce((s,r)=>s+r.cantidad,0)
 k.total=totalCompra(k.cantidad,k.precioUnitario,k.incluyeIgv);k.pagado=sum(k.pagos,x=>x.monto);k.estadoPago=estadoPago(k.total,k.pagado);k.comprobantes=docs.filter(f=>f.compraIds.includes(k.id))
 if(!k.anulada){l.comprado+=k.cantidad;l.recibido+=k.recibido;ks.push({...k,pedidoId:p.id,destino:p.proyecto||'Stock',proyectoId:p.proyectoId,pendiente:redondear2(k.total-k.pagado),sinComprobante:!k.comprobantes.length,compraId:k.id})}
 }
 l.estado=estadoLinea(l.cantidad,l.comprado,l.recibido)
 const cheapest=masBarata(l.cotizaciones)
 for(const x of [...l.cotizaciones,...l.compras]){
 x.precioConIgv=precioConIgv(x.precioUnitario,x.incluyeIgv);x.masBarata=l.cotizaciones[cheapest]===x
 if(x.anulada||p.cancelado)continue
 const id=norm(x.proveedor);providers.set(id,{id,nombre:x.proveedor,contacto:null,telefono:null,enlace:null})
 history.push({...x,orderId:p.id,materialId:m.id,color:l.color,tipo:x.pagos?'compra':'cotizacion',cantidad:x.cantidad??x.cantidadDisponible??null,precio:x.precioConIgv})
 }
 }
 p.estado=p.cancelado?'anulado':estadoPedido(p.lineas.map(l=>l.estado))
 }
 history.sort((a,b)=>b.fecha.localeCompare(a.fecha))
 for(const v of d.suppliers85||[])providers.set(v.id,v)
 const prov=[...providers.values()].map(v=>{let hits=ks.filter(x=>x.proveedorId==v.id);return {...v,compras:hits.length,ultimaCompra:hits.map(x=>x.fecha).sort().pop()||null}})
 return {ks,history,prov}
}
export async function api(path,opt={}){
 if(esDiseno116(path))return llamarDiseno116(path,opt,ErrorApi as any)
 const u=new URL(path,location.origin),q=u.searchParams,route=u.pathname.slice(5),[type,id,act,sub,op]=route.split('/'),method=opt.method||'GET',input=type!='stock'&&id!='importar'&&typeof opt.body=='string'?JSON.parse(opt.body):{},d=db(),before=storage.getItem(key),{mats,orders,docs}=d,{ks,history,prov}=totals(d),m=mats.find(x=>x.id==id),p=orders.find(x=>x.id==id)
 const all=orders.flatMap(p=>p.lineas.map(l=>({l,p}))),pairs=all.flatMap(v=>v.l.compras.map(k=>({...v,k}))),visible=puedeVerPrecios(rol)
 const subset=(x)=>visible?x:{...x,lineas:x.lineas.map(({compras,cotizaciones,...l})=>l)}
 if(method=='GET'){
 if(type=='proyectos'){const lista=team?(d.projects94||[]).map(x=>({...x,items:[]})):projects;return id?lista.find(x=>x.id==id):lista}
 if(type=='archivos')return {url:await urlArchivo(id)}
 if(type=='materiales'){
 if(!id)return Promise.all(mats.map(async x=>({...x,imagenUrl:x.archivoId?await urlArchivo(x.archivoId):x.imagenUrl,libre:x.stock.length?x.stock.reduce((sum,c)=>sum+plan(d,x,c.color).available,0):null})))
 if(id=='parecidos'){const tokens=norm(q.get('nombre')).split(' ').filter(t=>t.length>2);return mats.filter(x=>tokens.some(t=>norm(x.nombre).includes(t))).slice(0,6)}
 if(act=='fotos')throw Error('La búsqueda externa está desactivada en pruebas. Puedes cargar una foto local.')
 if(act=='historial-precios')return {material:m,filas:history.filter(x=>x.materialId==id)}
 }
 if(type=='pedidos')return id?subset(p):orders.filter(x=>!q.get('estado')||q.get('estado')==x.estado).map(subset)
 if(type=='pedidos-pendientes-de-material'){
 const mid=q.get('materialId'),color=q.get('color')
 return {enStock:stock(mats.find(x=>x.id==mid),color)?.cantidad??null,pendientes:all.filter(({p,l})=>!p.cancelado&&l.materialId==mid&&eq(l.color,color)&&l.cantidad>l.recibido+1e-9).map(({p,l})=>({pedidoId:p.id,solicitante:p.solicitante,proyecto:p.proyecto,pedido:l.cantidad,comprado:l.comprado,recibido:l.recibido,porRecibir:l.cantidad-l.recibido}))}}
 if(type=='pendientes')return pendientesDe(rol,[],{liberacionActiva:false},orders.filter(x=>!x.cancelado).map(x=>({...x,proyectoActivo:true,lineas:x.lineas.map(l=>({...l,pedido:l.cantidad}))})))
 if(type=='proveedores')return prov
 if(type=='materiales-precios')return mats.flatMap(x=>{let h=history.filter(v=>v.materialId==x.id);return h.length?[{materialId:x.id,material:x.nombre,unidad:x.unidadCompra,ultimo:h[0],masBajo:h.reduce((a,b)=>a.precio<=b.precio?a:b),proveedores:new Set(h.map(y=>norm(y.proveedor))).size,registros:h.length}]:[]})
 if(type=='comprobantes')return docs.filter(x=>x.estado==q.get('estado'))
 if(type=='resumen-compras'){
 const pendiente=ks.filter(x=>x.estadoPago!='pagado'),total=xs=>({comprado:sum(xs,x=>x.total),pagado:sum(xs,x=>x.pagado)}),count=s=>docs.filter(x=>x.estado==s).length
 return {pedidosPorEstado:Object.fromEntries(['pedido','en_compra','recibido_parcial','recibido','anulado'].map(s=>[s,orders.filter(p=>p.estado==s).length])),pagos:{pendienteTotal:sum(pendiente,x=>x.pendiente),comprasPorPagar:pendiente.length,lista:pendiente},comprobantes:{porControlar:count('pendiente'),enRevision:count('en_revision'),controlados:count('controlado'),comprasSinComprobante:ks.filter(x=>x.sinComprobante).length},porProyecto:[...new Set(ks.map(x=>x.proyectoId))].map(proyectoId=>{let hits=ks.filter(x=>x.proyectoId==proyectoId);return {proyectoId,nombre:hits[0].destino,compras:hits.length,...total(hits)}}),totales:total(ks)}
 }
 throw Error('No se encontró la vista solicitada')
 }
 let result={},message='Cambios guardados localmente'
 const addMat=(nombre,tipo,unidad)=>{check(nombre.trim()&&unidad.trim(),'Completa nombre y unidad');check(!mats.some(x=>identity(x.nombre)===identity(nombre)),'Ya hay un material con ese nombre');let v=material(uid(),nombre,tipo,unidad);mats.push(v);return v}
 if(type=='stock'){
 allow('stock.editar')
 if(id=='excel'){
 if(!team)throw Error('Entra al equipo para importar el Excel en la nube.')
 if(d.sample){
 check(!storage.getItem(key+'-local'),'Hay un inventario local previo. Pulsa Abrir inventario local antes de cargar otro archivo.')
 if(before&&!confirm('La carga iniciará un inventario local independiente. Los cambios de ejemplo se conservarán en el modo de muestra. ¿Continuar?'))throw Error('Importación cancelada')
 if(before)localStorage.setItem(key+'-sample',before)
 const fresh=seed();mats.splice(0,mats.length,...fresh.mats);for(const k of Object.keys(d))delete d[k]; Object.assign(d,fresh,{mats})
 }
 let sheets;try{const {default:xlsx}=await import('read-excel-file/universal-single-thread');sheets=await xlsx(opt.body)}catch{throw Error('No se pudo leer el Excel .xlsx')}
 const {items,avisos,hojasOmitidas}=leerExcelAlmacen(sheets),filas=compararConPlataforma(items.map(x=>({...x,nombre:canon(clean(x.nombre)),unidad:unitKey(x.unidad)})),mats)
 check(!avisos.some(x=>x.includes('aparece dos veces')),'Hay filas repetidas. Corrige los duplicados antes de importar. '+avisos.filter(x=>x.includes('aparece dos veces')).map(x=>x.split(': se usó')[0]).join(' · '))
 const gear=readGear(sheets,avisos);if(gear.length)hojasOmitidas.splice(0,hojasOmitidas.length,...hojasOmitidas.filter(x=>norm(x)!=='herramientas'))
 check(filas.length||gear.length,'No encontré cantidades en el archivo oficial.')
 const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',opt.body))).join('-')
 check(!d.imports?.some(b=>b.fingerprint===fingerprint&&!b.undone),'Este Excel ya se procesó. Consulta el historial.')
 check(storage.getItem(key)===before,'El inventario cambió durante la lectura. Vuelve a elegir el archivo.')
 const fileId=await subirArchivo(new Blob([opt.body],{type:'application/octet-stream'}))
 for(const f of filas){
 if(f.piezas&&f.piezas.some(p=>p.l>6000)&&f.piezas.some(p=>p.l>0&&p.l<=6000)){
 // Una carga posterior puede repetir exactamente las mismas piezas en revisión.
 // Si cambió el detalle, mantener la fila completa para conciliación.
 if(f.materialId){
  const shape=xs=>xs.map(x=>[x.l,x.n,x.w||0].join('/')).sort().join('|')
  const observed=d.pendingLengths.filter(x=>x.mid===f.materialId)
  const available=d.pieces.filter(x=>x.mid===f.materialId&&x.n)
  const current=mats.find(m=>m.id===f.materialId)
  if(!observed.length||shape(observed)!==shape(f.piezas.filter(x=>x.l>6000))||shape(available)!==shape(f.piezas.filter(x=>x.l<=6000))||current?.stock[0]?.cantidad!==available.reduce((n,p)=>n+p.l*p.n,0)/1000)continue
 }
 f.observadas=f.piezas.filter(p=>p.l>6000)
 f.piezas=f.piezas.filter(p=>p.l<=6000)
 f.cantidad=f.piezas.reduce((sum,p)=>sum+p.l*p.n,0)/1000
 avisos.push(f.material+' · largos mayores de 6 m apartados. Revisa Piezas y retazos.')
 }
 }
 const batch=reconcile(d,filas,{fingerprint,name:opt.name||'Inventario.xlsx',fileId,avisos,hojasOmitidas},addMat)
 batch.by=session.id
 for(const f of filas)if(f.move&&f.observadas){
 f.held=[]
 for(const p of f.observadas)d.pendingLengths.push({...p,mid:f.materialId,id:uid(),cell:f.hoja+' · '+p.l+' mm'})
 }
 documentar107(gear,fingerprint,d)
 mergeGear(d,batch,gear)
 if(typeof DOMParser!=='undefined')try{
  const {attach}=await import('./images')
  await attach(opt.body,sheets,d,batch,subirArchivo)
 }catch{batch.avisos.push('No se pudieron recuperar las imágenes. El inventario se procesó sin ellas.')}
 message='Excel leído · comprueba el estado de sincronización'
 const count=s=>filas.filter(f=>!f.reason&&f.accion==s).length
 result={aplicado:true,avisos,hojasOmitidas,filas,resumen:{materialesNuevos:filas.filter(x=>x.status=="Creado").length,actualiza:count('actualiza'),sinCambio:count('sin_cambio'),cambios:filas.length-count('sin_cambio')}}
 }else{
 const {filas,errorGeneral}=analizarCargaStock(opt.body,mats);check(!errorGeneral,errorGeneral)
 for(let f of filas.filter(x=>['actualiza','crea'].includes(x.accion))){const v=mats.find(x=>x.id==f.materialId);check(!linear(v),'Usa Piezas y retazos para el conteo de largos.');move(d,v,f.color,f.cantidad,'Conteo CSV');if(f.ubicacion)relocate(d,v,f.ubicacion)}
 result={filas}
 }
 }else if(type=='materiales'){
 allow(id=='desde-pedido'?'pedido.crear':'stock.editar')
 if(id=='importar'){
 const {validos,errores}=parsearCsvMateriales(opt.body)
 for(const x of validos){const v=addMat(x.nombre,x.tipo,x.unidadCompra);Object.assign(v,x)}
 result={importados:validos.length,errores}
 }else if(!id||id=='desde-pedido')result=addMat(input.nombre,input.tipo,input.unidadCompra||input.unidad)
 else if(act=='stock'){check(!(['tubo','perfil'].includes(m.tipo)&&m.unidadCompra==='m'),'Usa Piezas y retazos para modificar los largos.');move(d,m,input.color,input.cantidad,'Conteo manual')}
 else if(act=='imagen'){m.archivoId=input.archivoId;m.imagenUrl=null;m.photo=input.archivoId?{source:input.source||'Archivo local',page:input.page,provider:input.provider,state:input.state||'Referencial',by:session?.id||rol,at:now()}:null}
 else if(act=='foto-web'){m.imagenUrl=input.url;m.archivoId=null;m.photo={state:"Referencial",source:input.source||'Catálogo de muestra',by:rol,at:now()}}
 else {
 if('ubicacion' in input)relocate(d,m,input.ubicacion)
 Object.assign(m,input)
 }
 if(act==='imagen')logChange(d,m,'Foto · '+(m.photo?.source||'Retirada'),session?.id||rol)
 }else if(type==='conciliar'){
  check(rol==='admin')
  const x=d.review94[input.index]
  const saldo=d.mats.find(m=>m.id===x.mid)?.stock.find(s=>eq(s.color,x.color))
  check(saldo&&saldo.cantidad===input.qty,'El conteo difiere del saldo. Actualiza la ficha y vuelve a verificar.')
  result={qty:input.qty,by:session.id,at:now()}
  ;(d.resolved94??={})[input.index]=result
  message='Conteo verificado'
 }else if(type==='proyectos'){
  check(rol==='admin')
  const nombre=input.nombre.trim(),cliente=input.cliente.trim(),codigoOp=input.codigoOp.trim()
  check(nombre&&cliente&&codigoOp,'Completa los datos del proyecto.')
  const lista=d.projects94??=[]
  check(!lista.some(x=>norm(x.codigoOp)===norm(codigoOp)),'Ese código ya está en uso.')
  result={id:uid(),nombre,cliente,codigoOp,normaAplicable:input.normaAplicable,creadoEn:now(),by:actor()}
  lista.unshift(result);message='Proyecto registrado'
 }else if(type==='proveedores'){
 allow('compra.registrar')
 const nombre=input.nombre.trim(),key85=norm(nombre)
 check(nombre&&(!id||decodeURIComponent(id)===key85),'Revisa el nombre del proveedor.')
 const list=d.suppliers85??=[]
 const old=list.find(x=>x.id===key85)
 check(id||!prov.some(x=>x.id===key85),'Ya existe este proveedor. Usa Editar.')
 const data={id:key85,nombre,telefono:input.telefono,contacto:input.contacto,nota:input.nota,ruc:input.ruc,by:actor(),at:now()}
 if(data.ruc)check(/^\d{11}$/.test(data.ruc)&&!list.some(x=>x.id!==key85&&x.ruc===data.ruc),'Revisa los 11 dígitos del RUC y que no esté repetido.')
 if(old)Object.assign(old,data);else list.push(data)
 }else if(type==='planta'){
 const e={...input,id:uid(),by:actor(),at:now()}
 const next={...db(),plant89:[...(d.plant89||[]),e]}
 validatePlant(next,d,{id:actor(),role:['planta','editor'].includes(area)?'editor':rol==='admin'?'admin':'consulta'})
 d.plant89=next.plant89
 result=e
 }else if(type==='productos'){
 allow('stock.editar')
 if(act==='cost'){
  check(rol==='admin')
  const product=d.products87?.find(x=>x.id===id),v=product?.versions.find(x=>x.token===input.token)
  check(v,'Revisa la ficha publicada.')
  const report=estimate(requirements(d,v,input.units,history),input.units,input.form)
  check(JSON.stringify(report)===JSON.stringify(input.report),'Cambió el costo. Revisa los precios.')
  ;(d.costs88??=[]).push({...report,productId:id,token:v.token,at:now(),by:actor(),form:input.form})
  message='Estimación registrada'
 }else if(act==='orden'){
  const product=d.products87?.find(x=>x.id===id),v=product&&current(product)
  check(v&&input.rev===v.rev,'La revisión vigente cambió. Vuelve a abrir la ficha.')
  const lines=expand(d,v,input.units).map(l=>({...l,length:l.offcut?.l||l.length,width:l.offcut?.w}))
  result=createOP(d,{...input,product:title(product,v,input.units),lines})
  result.bom87={productId:id,rev:v.rev,units:input.units}
 }else result=updateProduct(d,id,act,input,actor(),rol==='admin')
 }else if(type==='produccion'&&act==='lote'){
 const o=d.production86?.find(x=>x.id===id)
 check(rol==='admin'&&o&&!o.lote104&&!o.bom87,'Solo Administración puede confirmar un lote pendiente.')
 check(Number.isInteger(input.cantidad)&&input.cantidad>0&&input.cantidad<=1000000,'Revisa las unidades del lote.')
 o.lote104={cantidad:input.cantidad,at:now(),by:actor()}
 }else if(type==='produccion'&&act==='despachar'){
 allow('despacho.registrar')
 const e={...input,id:uid(),by:actor(),at:now(),op:id}
 const next={...d,despachos103:[...(d.despachos103||[]),e]}
 validar103(next,d,area,actor())
 d.despachos103=next.despachos103
 result=e
 }else if(type==='produccion'&&act!=='purchase'){
 allow('stock.editar')
 if(!id)result=createOP(d,input)
 else prepare(d,d.production86?.find(o=>o.id===id),act)
 }else if(type=='pedidos'||type==='produccion'&&act==='purchase'){
 if(!id||type==='produccion'){
 if(type==='produccion')Object.assign(input,prepare(d,d.production86?.find(o=>o.id===id),act))
 allow('pedido.crear');check(input.lineas.length,'Agrega una línea')
 const seen=new Set()
 const lines=input.lineas.map(l=>{
 const mat=mats.find(x=>x.id===l.materialId);check(mat,'Material desconocido')
 validateQty(mat.unidadCompra,l.cantidad)
 const color=l.color?.trim()||null,pk=JSON.stringify([mat.id,norm(color||'')])
 check(!seen.has(pk),'Agrupa las cantidades del mismo material y color.');seen.add(pk)
 if(input.restock)check(plan(d,mat,color).need===l.cantidad&&!d.pendingLengths.some(x=>x.mid===mat.id),'Cambió la necesidad. Vuelve a Reposición.')
 return {materialId:mat.id,color,cantidad:l.cantidad}
 })
 result=pedido(uid(),input.proyectoId||null,lines,input.nota)
 if(input.project?.trim()){result.proyecto=input.project.trim();result.proyectoId='ref-'+norm(result.proyecto);result.motivo='proyecto'}
 Object.assign(result,{op:input.op?.trim(),itemId:input.itemId,solicitante:actor(),restock:!!input.restock})
 if(type==='produccion')result.productionId=id
 orders.unshift(result)
 }else if(id=='lineas'){
 const {p,l}=all.find(v=>v.l.id==act);check(!p.cancelado)
 if(!sub){allow('pedido.corregir');check(!pending(l),'Resuelve la aprobación pendiente.');check(method!=='DELETE'||!l.compras.length&&!l.proposals?.length,'Conserva la línea con historial de compras.')
 if(method=='DELETE'){check(p.lineas.length>1&&!l.comprado,'No puedes quitar la única línea o una línea con compras.');p.lineas=p.lineas.filter(v=>v!==l)}
 else{check(input.cantidad>0&&input.cantidad>=l.comprado&&(!esUnidadEntera(l.unidad)||Number.isInteger(input.cantidad)),'Revisa la cantidad y las unidades ya compradas.');l.cantidad=input.cantidad}
 }else{
 if(sub==='cotizaciones'){allow('cotizacion.registrar');quote(l,input)}
 else if(sub==='propuestas'){allow('compra.registrar');propose(l,input)}
 else if(sub==='decision'){check(rol==='admin','Se requiere aprobación de administración.');decideOrder(l,input)}
 else throw Error('Selecciona una cotización y solicita aprobación.')
 }
 }else{allow('pedido.corregir');check(!p.lineas.some(l=>l.comprado||pending(l)),'Resuelve las propuestas y anula las compras primero');p.cancelado=true}
 }else if(type=='cotizaciones'){
 allow('cotizacion.registrar');check(!all.some(({l})=>l.proposals?.some(a=>a.quoteId===id)),'Conserva la oferta asociada a una decisión.');all.forEach(({l})=>l.cotizaciones=l.cotizaciones.filter(x=>x.id!=id))
 }else if(type=='compras'){
 let {l,k,p:order}=pairs.find(v=>v.k.id==id);check(!k.anulada)
 if(act=='recepciones'){
 allow('recepcion.registrar');receive(d,order,l,k,input);message='Recepción registrada · Revisa la sincronización'
 }else if(act=='pagos'){
 allow('pago.registrar');check(input.monto>0&&k.pagado+input.monto<=k.total+.100001,'El monto supera el saldo de la compra');k.pagos.push({id:uid(),fecha:now(),...input})
 }else{allow('compra.registrar');check(!k.recibido&&!k.pagos.length&&!k.comprobantes.length,'Revisa recepciones, comprobantes y pagos antes de anular.');k.anulada=true;k.voidBy=actor();k.voidAt=now()}
 }else if(type=='recepciones'){
 allow('recepcion.registrar');const {k,l,p:order}=pairs.find(v=>v.k.recepciones.some(r=>r.id==id)),r=k.recepciones.find(x=>x.id==id);reverseReceipt(d,order,l,k,r)
 }else if(type=='pagos'){allow('pago.registrar');pairs.forEach(({k})=>k.pagos=k.pagos.filter(x=>x.id!=id))}
 else if(type=='comprobantes'){
 const f=docs.find(v=>v.id==id)
 if(act=='controlar'){allow('comprobante.controlar');f.estado='controlado'}
 else if(id){allow('comprobante.subir');check(f.estado!='controlado');d.docs=docs.filter(v=>v.id!=id)}
 else{
 allow('comprobante.subir');check(!docs.some(x=>eq(x.numero,input.numero)&&x.proveedorId==input.proveedorId),'Número repetido para el proveedor')
 const group=ks.filter(k=>input.compraIds.includes(k.id)),esperado=sum(group,x=>x.total)
 check(group.length&&group.every(x=>x.proveedorId===input.proveedorId),'Compras de proveedores distintos')
 docs.unshift({...input,id:uid(),proveedor:group[0].proveedor,esperado,estado:estadoInicialComprobante(input.monto,esperado),subidoPor:names[rol],pedidos:[...new Set(group.map(x=>x.pedidoId))],fecha:now()})
 }
 }else throw Error('Operación desconocida')
 if(type==='planta'&&area==='planta'){
 check(storage.getItem(key)===before);write(JSON.stringify({...db(),plant89:d.plant89}));window.dispatchEvent(new CustomEvent('saved',{detail:message}));return result
 }
 totals(d)
 for(const o of orders)for(const l of o.lineas)for(const k of l.compras)delete k.comprobantes
 check(storage.getItem(key)===before,"El inventario cambió. Recarga e inténtalo de nuevo.")
 write(JSON.stringify(d))
 window.dispatchEvent(new CustomEvent('saved',{detail:message}))
 return result
}
