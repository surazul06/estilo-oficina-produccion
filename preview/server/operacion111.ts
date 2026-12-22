// Exclusivo de pruebas y compilación. El origen es un documento, nunca una conexión.
import {preparar115,montar115} from './nativa115'
import {mkdtempSync,rmSync,copyFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createClient} from '@libsql/client'
import {drizzle} from 'drizzle-orm/libsql/web'
import {crearAppProduccion} from '../../src/produccion'
import {crearUsuarioInvitado} from '../../src/api/auth'
import {ROLES} from '../../src/domain/tipos'
import * as schema from '../../src/db/schema'
import {ejecutar92,migraciones} from './runtime92'

const tablas='usuario material stock modelo version_modelo pieza accesorio_modelo proyecto item_proyecto avance_estacion despacho proveedor pedido linea_pedido cotizacion compra recepcion pago comprobante comprobante_compra'.split(' ')
function exigir(ok,etapa){if(!ok)throw Error('Ensayo V11.1 · '+etapa)}
export async function operacion111(origen){
 exigir(origen?.sample===false&&origen.mats?.length,'origen')
 const dir=mkdtempSync(join(tmpdir(),'eo111-')),base=join(dir,'operacion.db'),respaldo=join(dir,'inicio.db')
 const config={baseURL:'https://ensayo.example.com',secret:crypto.randomUUID()+crypto.randomUUID()}
 const entorno={BETTER_AUTH_URL:config.baseURL,BETTER_AUTH_SECRET:config.secret,ACCESO_ABIERTO:'false'}
 const abrir=async()=>{
  const c=createClient({url:'file:'+base})
  try{
   await c.execute('PRAGMA foreign_keys=ON')
   await c.execute('PRAGMA journal_mode=DELETE')
   return c
  }catch(e){c.close();throw e}
 }
 let c,app,peticiones=0,bloqueos=0
 const sesiones=new Map()
 const montar=()=>{app=crearAppProduccion(entorno,{db:drizzle(c,{schema}) as any});montar115(app,c)}
 async function api(rol,ruta,body?,method=body===undefined?'GET':'POST',rechazo=0){
  const headers={'content-type':'application/json',origin:config.baseURL,cookie:sesiones.get(rol)||''}
  const solicitar=()=>app.request(config.baseURL+'/api/'+ruta,{method,headers,body:JSON.stringify(body)})
  let r=await solicitar()
  // La aplicación agrupa las sesiones de esta estación. Respetar el plazo que indica el servidor.
  if(r.status===429&&ruta==='auth/sign-in/email'){
   const segundos=Number(r.headers.get('X-Retry-After')??r.headers.get('Retry-After'))
   exigir(segundos>0&&segundos<=12,'espera de sesión')
   await new Promise(resolve=>setTimeout(resolve,segundos*1000+200))
   r=await solicitar()
  }
  peticiones++
  exigir(rechazo?r.status===rechazo:r.ok,method+' '+ruta.replace(/[a-f0-9-]{36}/ig,'id')+' '+r.status)
  if(rechazo){bloqueos++;return}
  if(ruta==='auth/sign-in/email')sesiones.set(rol,r.headers.get('set-cookie')?.split(';')[0])
  return r.status===204?{}:await r.json()
 }
 async function integridad(){
  exigir(!(await c.execute('PRAGMA foreign_key_check')).rows.length&&(await c.execute('PRAGMA integrity_check')).rows[0][0]==='ok','integridad')
 }
 const contar=async()=>Array.from((await c.execute('SELECT '+tablas.map(t=>'(SELECT count(*) FROM '+t+')').join(','))).rows[0])
 try{
  c=await abrir()
  for(const paso of migraciones())await c.executeMultiple(paso)
  const informe=await ejecutar92(structuredClone(origen),async query=>{
   const lote=[]
   for(const t of tablas){
    const filas=await query('SELECT * FROM '+t)
    if(!filas.length)continue
    const cols=Object.keys(filas[0])
    exigir(cols.every(k=>/^[a-z_0-9]+$/.test(k)),'columnas')
    lote.push({sql:'INSERT INTO '+t+' ('+cols.join(',')+') SELECT '+cols.map(k=>"json_extract(value,'$."+k+"')").join(',')+' FROM json_each(?)',args:[JSON.stringify(filas)]})
   }
   await c.batch(lote,'write')
  })
  exigir(informe.reversion,'copia')
  await integridad()
  await preparar115(c,origen)
  const inicial=await contar()
  c.close()
  copyFileSync(base,respaldo)
  c=await abrir()
  montar()
  await api(null,'proyectos',undefined,'GET',401)
  for(const rol of ROLES){
   const correo=rol+'@example.com',clave=crypto.randomUUID()
   await crearUsuarioInvitado(drizzle(c,{schema}) as any,{nombre:rol,rol,correo,clave},config)
   await api(rol,'auth/sign-in/email',{email:correo,password:clave})
   exigir((await api(rol,'yo')).rol===rol,'sesión')
  }
  const lista=await api('almacen','materiales')
  exigir(lista.length===origen.mats.length&&origen.mats.every(m=>{
   const x=lista.find(y=>y.id===m.id)
   return x?.nombre===m.nombre&&x.stock.length===m.stock.length&&m.stock.every(s=>x.stock.some(y=>y.cantidad===s.cantidad&&(y.color||'')===(s.color||'')))
  }),'saldos')
  const sufijo=crypto.randomUUID().slice(0,8)
  const ficha={nombre:'Ensayo '+sufijo,tipo:'tablero',espesorMm:18,unidadCompra:'plancha',unidadConsumo:'m2',factorConversion:5.246}
  await api('ventas','materiales',ficha,'POST',403)
  const mat=(await api('almacen','materiales',ficha)).id
  await api('almacen','materiales/'+mat+'/stock',{color:'Haya',cantidad:3},'PUT')
  await api(null,'equipo/estado',undefined,'GET',401)
  await api('ventas','equipo/estado',undefined,'GET',403)
  const previo=await api('almacen','equipo/inventario')
  const cuenta={rev:previo.rev,id:mat,color:'haya',cantidad:5}
  await api('planta','equipo/saldo',cuenta,'PUT',403)
  await api('almacen','equipo/saldo',{...cuenta,cantidad:1.5},'PUT',422)
  const ajuste=await api('almacen','equipo/saldo',cuenta,'PUT')
  await api('almacen','equipo/saldo',cuenta,'PUT',409)
  exigir((await api('almacen','materiales')).find(m=>m.id===mat).stock[0].cantidad===5,'lectura oficial')
  await api('almacen','materiales/'+mat+'/stock',{color:'Haya',cantidad:3},'PUT')
  await api('almacen','equipo/saldo',{...cuenta,rev:ajuste.rev},'PUT',409)
  const modelo=(await api('diseno','modelos',{codigo:'EO-'+sufijo,nombre:'Mesa piloto',categoria:'mesa'})).id
  const version=(await api('diseno','modelos/'+modelo+'/versiones',{})).id
  await api('diseno','versiones/'+version+'/despiece',{piezas:[{nombre:'Tablero',area:'melamina',materialId:mat,largoMm:600,anchoMm:600,cantidadPorUnidad:1,claveColor:'melamina'}],accesorios:[]},'PUT')
  await api('diseno','versiones/'+version+'/validar',{})
  const proyectoId=(await api('ventas','proyectos',{nombre:'Ensayo '+sufijo,cliente:'Interno',normaAplicable:'expediente'})).id
  const itemId=(await api('ventas','proyectos/'+proyectoId+'/items',{descripcion:'Mesa',cantidad:2,versionModeloId:version,colores:{melamina:'Haya'}})).id
  const item='items/'+itemId
  await api('diseno',item+'/transicion',{hacia:'aprobado_tecnico'})
  const pedido=(await api('planta','pedidos',{proyectoId,itemId,lineas:[{materialId:mat,color:'Haya',cantidad:4}]})).id
  const linea=(await api('compras','pedidos/'+pedido)).lineas[0].id
  const compra=(await api('compras','pedidos/lineas/'+linea+'/compras',{proveedor:{nombre:'Interno '+sufijo},cantidad:4,precioUnitario:30,incluyeIgv:true})).id
  const entrada='compras/'+compra+'/recepciones'
  await api('compras',entrada,{cantidad:4},'POST',403)
  await api('almacen',entrada,{cantidad:4})
  await api('almacen',entrada,{cantidad:1},'POST',409)
  const proveedorId=(await c.execute({sql:'SELECT proveedor_id FROM compra WHERE id=?',args:[compra]})).rows[0][0]
  const factura=await api('compras','comprobantes',{tipo:'factura',numero:'PR-'+sufijo,proveedorId,monto:120,compraIds:[compra]})
  await api('contabilidad','comprobantes/'+factura.id+'/controlar',{})
  const pago='compras/'+compra+'/pagos'
  await api('compras',pago,{monto:120,medio:'transferencia'})
  await api('compras',pago,{monto:1,medio:'otro'},'POST',409)
  await api('planta',item+'/avance/melamina',{terminadas:2},'PUT')
  await api('coordinacion',item+'/despachos',{cantidad:2,documento:'PR-'+sufijo})
  await api('almacen',item+'/despachos',{cantidad:1},'POST',409)
  await integridad()
  c.close()
  c=await abrir()
  montar()
  const detalle=await api('almacen','pedidos/'+pedido)
  const recibido=detalle.lineas[0].recibido
  const saldo=(await api('almacen','materiales')).find(m=>m.id===mat).stock[0].cantidad
  const equipo=await api('admin','equipo/estado')
  const integrado=equipo.data.mats.find(m=>m.id===mat).stock[0].cantidad
  exigir(integrado===saldo&&equipo.extensiones===15&&equipo.data.tools.length===origen.tools.length,'lectura integrada tras reinicio')
  const despachado=(await api('coordinacion',item+'/despachos')).resumen.despachadas
  const total=(await api('gerencia','resumen-compras')).porProyecto.find(x=>x.proyectoId===proyectoId)
  const facturaOk=await c.execute({sql:"SELECT id FROM comprobante WHERE id=? AND estado='controlado'",args:[factura.id]})
  exigir(recibido===4&&saldo===7&&despachado===2&&total?.comprado===120&&total.pagado===120&&facturaOk.rows.length===1,'reinicio')
  await api('admin','auth/sign-out',{})
  await api('admin','yo',undefined,'GET',401)
  c.close()
  copyFileSync(respaldo,base)
  exigir(readFileSync(base).equals(readFileSync(respaldo)),'restauración')
  c=await abrir()
  montar()
  await integridad()
  exigir(JSON.stringify(await contar())===JSON.stringify(inicial),'reversión')
  await api('almacen','yo',undefined,'GET',401)
  return {integracion:{extensiones:equipo.extensiones,saldo:integrado,reinicio:true},roles:ROLES.length,peticiones,bloqueos,materiales:lista.length,saldos:informe.conteo.stock,recibido,saldo,despachado,pagado:total.pagado,reinicio:true,restaurado:true,integridad:true}
 }finally{if(c&&!c.closed)c.close();rmSync(dir,{recursive:true,force:true})}
}
