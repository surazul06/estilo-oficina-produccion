import {ejecutar92} from './runtime92'
import {puede,puedeVerPrecios} from '../../src/domain/permisos'
import {ROLES} from '../../src/domain/tipos'
const negar=status=>{throw Object.assign(Error('No se pudo verificar el corte'),{status})}
// La identidad proviene de la sesión que verificó el servidor. Nunca del cuerpo de la petición.
export async function puente109(db,identidad){
 if(!identidad||![...ROLES,'visor'].includes(identidad.rol))negar(403)
 const fila=await db.leer94()
 const datos=JSON.parse(fila.payload)
 if(datos.disabled91?.includes(identidad.id))negar(403)
 const conteos={}
 const informe=await ejecutar92(datos,async(_,api)=>{
  const app=api(identidad.rol,identidad.id)
  const yo=await app.request('/api/yo')
  if(!yo.ok||(await yo.json()).rol!==identidad.rol)negar(403)
  for(const ruta of ['materiales','modelos','proyectos','pedidos']){
   const respuesta=await app.request('/api/'+ruta)
   if(!respuesta.ok)negar(respuesta.status)
   conteos[ruta]=(await respuesta.json()).length
  }
 })
 if(!informe.reversion||Number((await db.leer94(true)).revision)!==Number(fila.revision))negar(409)
 const rol=identidad.rol
 return {revision:fila.revision,rol,conteos,precios:puedeVerPrecios(rol),stock:puede(rol,'stock.editar'),compras:puede(rol,'compra.registrar'),avance:puede(rol,'avance.registrar')}
}
