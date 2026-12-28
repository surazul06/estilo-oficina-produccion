import {ROLES} from '../../src/domain/tipos'
import {puede,puedeVerPrecios,type Accion} from '../../src/domain/permisos'
import {contenidoCoincide,EXTENSION_POR_TIPO,TAMANO_MAXIMO} from '../../src/api/archivos'
import {profile} from './access90.mjs'

const acciones:Accion[]=['proyecto.crear','item.cargar','biblioteca.editar','checklist.editar','item.revisar','item.liberar','stock.editar','optimizado.registrar','avance.registrar','proyecto.fecha','proyecto.archivar','proyecto.eliminar','despacho.registrar','pedido.crear','pedido.corregir','cotizacion.registrar','compra.registrar','recepcion.registrar','comprobante.subir','comprobante.controlar','pago.registrar','resumen.ver']
export const permisos108=()=>ROLES.map(rol=>({rol,precios:puedeVerPrecios(rol),acciones:acciones.filter(a=>puede(rol,a))}))

export function cuentas108(users,d){
 if(!users.length||new Set(users.map(u=>u.id)).size!==users.length||new Set(users.map(u=>u.hash)).size!==users.length)throw Error('Configuración de cuentas del piloto')
 const activas=users.filter(u=>!d.disabled91?.includes(u.id))
 if(!activas.some(u=>u.role==='admin'))throw Error('Administración de pruebas pendiente')
 const perfiles=activas.map(u=>profile(u,d))
 const areas=['admin','editor','almacen','planta','consulta']
 if(perfiles.some(p=>!areas.includes(p)))throw Error('Perfil de pruebas desconocido')
 return {activas:activas.length,suspendidas:users.length-activas.length,perfiles:Object.fromEntries(areas.map(p=>[p,perfiles.filter(x=>x===p).length]))}
}

// Las consultas devuelven conteos por rol sin identificadores personales ni secretos de acceso.
const consultas=[
 `SELECT rol,count(*) AS cantidad,
 sum(CASE WHEN NOT EXISTS(SELECT 1 FROM account a WHERE a.user_id=u.id) THEN 1 ELSE 0 END) AS sin_cuenta,
 sum(CASE WHEN trim(nombre)='' OR instr(trim(correo),'@')<2 THEN 1 ELSE 0 END) AS incompletos
 FROM usuario u GROUP BY rol`,
 'SELECT count(*) AS n FROM (SELECT lower(trim(correo)) FROM usuario GROUP BY lower(trim(correo)) HAVING count(*)>1)',
 `SELECT clave,tipo,tamano_bytes, url IS NOT NULL AND url<>'' AS publicado,
 id IN (SELECT imagen_archivo_id FROM material UNION SELECT imagen_archivo_id FROM modelo
 UNION SELECT plano_archivo_id FROM version_modelo UNION SELECT archivo_fuente_id FROM item_proyecto
 UNION SELECT imagen_archivo_id FROM item_proyecto UNION SELECT ficha_archivo_id FROM item_proyecto
 UNION SELECT archivo_id FROM optimizado UNION SELECT archivo_id FROM comprobante) AS vinculado FROM archivo`
]
export async function revision108(fuente,leer,operativas:string[]=[],recibir=(filas)=>{}){
 const [roles,duplicados,archivos,...filas]=await fuente.batch([...consultas,...operativas],'read')
 recibir(filas)
 const r={usuarios:0,sinCuenta:0,incompletos:0,desconocidos:0,duplicados:Number(duplicados.rows[0].n),permisos:permisos108().map(p=>({...p,usuarios:0})),
  archivos:archivos.rows.length,vinculados:0,verificados:0,inconsistentes:0,noLeidos:0,sinUrl:0}
 for(const u of roles.rows){
  r.usuarios+=u.cantidad;r.sinCuenta+=u.sin_cuenta;r.incompletos+=u.incompletos
  const p=r.permisos.find(p=>p.rol===u.rol)
  if(p)p.usuarios=u.cantidad
  else r.desconocidos+=u.cantidad
 }
 const revisar=async f=>{
  if(f.vinculado)r.vinculados++
  if(!f.publicado)r.sinUrl++
  if(!/^[a-f0-9-]{36}\.(pdf|jpg|png|webp)$/i.test(f.clave)||EXTENSION_POR_TIPO[f.tipo]!==f.clave.split('.')[1]||f.tamano_bytes<=0||f.tamano_bytes>TAMANO_MAXIMO){r.inconsistentes++;return}
  try{
   const bytes=await leer(f.clave)
   if(!bytes)r.noLeidos++
   else if(bytes.length!==f.tamano_bytes||!contenidoCoincide(f.clave,bytes))r.inconsistentes++
   else r.verificados++
  }catch{r.noLeidos++}
 }
 for(let i=0;i<r.archivos;i+=4)await Promise.all(archivos.rows.slice(i,i+4).map(revisar))
 return r
}
