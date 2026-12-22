import {Control108} from './Control108'
import {useEffect,useState} from 'react'
import {request} from './session81'

const campos={nombre:'nombre',tipo:'tipo',unidad_compra:'unidad de compra',unidad_consumo:'unidad de consumo',factor_conversion:'factor de conversión',espesor_mm:'espesor',plancha_largo_mm:'largo de plancha',plancha_ancho_mm:'ancho de plancha',merma:'merma',ambiguo:'más de una coincidencia',variante:'color duplicado',cantidad:'cantidad disponible'}

export function Ensayo106({rev}){
 const [dato,set]=useState<any>(null)
 const [mensaje,estado]=useState('Consultando el ensayo…')
 useEffect(()=>{
  let activo=true
  request('ensayo106').then(({ensayo})=>{
   if(activo){set(ensayo);estado('Sin ensayo registrado en esta copia.')}
  }).catch(()=>{if(activo)estado('No se pudo consultar el ensayo. Vuelve a abrir el panel.')})
  return ()=>{activo=false}
 },[])
 return <section className="panel90" style={{overflowWrap:'anywhere'}}>
  <h2>Ensayo de migración</h2>
  {!dato?<p>{mensaje}</p>:<>
   {dato.corte115&&<>
    <h3>Validación de la V11.5</h3>
    {dato.corte115.operacion.integracion?.reinicio&&<p>Prueba de integración · La aplicación oficial y Equipo leyeron el mismo saldo de {dato.corte115.operacion.integracion.saldo} planchas al reiniciar la copia. Se comprobaron {dato.corte115.operacion.integracion.extensiones} tablas adicionales.</p>}
    {dato.corte115.retorno?.restaurado&&<p>Retorno comprobado en una copia aislada de la V11.4 · Revisión {dato.corte115.retorno.revision} · {dato.corte115.retorno.adjuntos} adjuntos recuperados. El inventario de origen se mantuvo intacto durante el ensayo.</p>}
    {dato.pendientes&&<section className="box">
     <strong>Producción pendiente · Revisión {dato.revisionActual}</strong>
     <p>Almacén · {dato.pendientes.excel} observaciones del Excel · {dato.pendientes.sinConteo} materiales sin conteo.</p>
     <p>Equipo de prueba · {dato.pendientes.titulares} cuentas sin conformidad · {dato.pendientes.roles} sin rol de destino asignado.</p>
     <p>Falta validar el respaldo oficial con los adjuntos privados y confirmar los permisos con cada titular.</p>
    </section>}
    <p><strong>Ensayo de operación · Revisión {dato.corte115.revision}</strong></p>
    <p>{dato.corte115.operacion.peticiones} solicitudes en la aplicación oficial · {dato.corte115.operacion.bloqueos} rechazos esperados · {dato.corte115.operacion.roles} perfiles temporales</p>
    <details><summary>Ver resultados del ensayo</summary>
     <p>La prueba utilizó una copia aislada del piloto. Los siguientes movimientos son simulados y no modifican el inventario del equipo.</p>
     <p>Mesa de prueba · Ficha técnica y despiece validados · {dato.corte115.operacion.despachado} unidades despachadas.</p>
     <p>Tablero de prueba · 3 planchas iniciales + {dato.corte115.operacion.recibido} recibidas = {dato.corte115.operacion.saldo} al reiniciar.</p>
     <p>Comprobante controlado · S/ {dato.corte115.operacion.pagado} registrados en la prueba. No se realizó ninguna transferencia.</p>
     <p>{dato.corte115.operacion.reinicio&&dato.corte115.operacion.restaurado&&dato.corte115.operacion.integridad?'Reinicio, restauración y referencias verificados.':'Pendiente de verificar.'}</p>
    </details>
    <p>Datos persistentes · {dato.corte115.persistencia.conteos.materiales} materiales · {dato.corte115.persistencia.conteos.herramientas} herramientas · {dato.corte115.persistencia.extensiones} tablas adicionales verificadas</p>
    <p>Pruebas aisladas · {dato.corte115.pruebas.roles} roles · {dato.corte115.pruebas.permitidas} acciones permitidas · {dato.corte115.pruebas.denegadas} denegadas · {dato.corte115.pruebas.anonimas} bloqueadas sin sesión</p>
    <p>Respaldo cifrado del piloto · Revisión {dato.corte115.revision} · {dato.corte115.recuperados} adjuntos recuperados · {new Date(dato.corte115.hora).toLocaleString('es-PE',{timeZone:'America/Lima'})}</p>
    {rev!==dato.corte115.revision&&<p>Hay cambios posteriores al respaldo de instalación.</p>}
    <p>La validación utiliza cuentas de prueba. Falta la aceptación de cada titular.</p>
    <h3>Último ensayo oficial · V10.8</h3>
   </>}
   <p>Copia temporal del {new Date(dato.hora).toLocaleString('es-PE',{timeZone:'America/Lima'})} · Lima · Piloto v{dato.revision}</p>
   {(dato.historico||rev!==dato.revision)&&<p><strong>Ensayo histórico.</strong> Repetir con la versión actual antes del pase.</p>}
   <Control108 informe={dato.control108}/>
   {dato.reglas&&<details><summary>Equivalencias aplicadas en la copia · {dato.ajustes.length} ajustes</summary>
    <p>Vidrios · {dato.reglas.vidrio} · Acrílicos · {dato.reglas.acrilico} · Perfiles · {dato.reglas.perfil} · Correderas por par · {dato.reglas.par}</p>
    <p>Nombres normalizados · {dato.reglas.alias}. Se conserva el identificador oficial.</p>
    {dato.ajustes.map((a,i)=><p key={i}><strong>{a.material}</strong> · {a.regla}</p>)}
   </details>}
   {dato.circuito&&<p>Prueba con datos simulados verificada · Producto, lista de materiales, proyecto, compra, recepción, pago, comprobante, planta y despacho.</p>}
   {dato.aislados>0&&<p>Saldo separado · Confirma los largos del tubo corrugado antes de migrar. Se conservó el saldo de origen.</p>}
   <p><strong>{dato.conflictos||dato.aislados?'Revisión pendiente':'Sin conflictos de materiales ni saldos'}</strong> · {dato.reversion?'Reversión verificada':'Reversión pendiente'}</p>
   <p>Base oficial · {dato.origen.material} materiales · {dato.origen.stock} saldos · {dato.origen.proyecto} proyectos</p>
   <p>Altas simuladas · {dato.altas} materiales · {dato.saldos} saldos · {dato.operaciones} registros vinculados</p>
   {dato.revisar?.length>0&&<details><summary>Revisar diferencias · {dato.revisar.length}</summary>
    <p>Compara cada ficha del piloto con el registro oficial antes de proponer una equivalencia.</p>
    {dato.revisar.map((x,i)=><p key={i}><strong>{x.material}</strong><br/>{x.campos.map(k=>campos[k]).join(' · ')}</p>)}
   </details>}
   <details><summary>Ver conciliación de {dato.tablas} tablas</summary>
    <p>{dato.coincidentes} materiales equivalentes · {dato.iguales} saldos idénticos</p>
    <p>{dato.materialesEnConflicto} materiales y {dato.saldosEnConflicto} saldos en conflicto · {dato.omitidos} saldos omitidos · {dato.aislados||0} separados</p>
    {dato.conflictos>0&&<p>Los documentos dependientes quedan pendientes hasta resolver los conflictos.</p>}
    <p>La reversión cubre las tablas operativas. Los archivos oficiales se comprueban por separado. No autoriza el pase a producción.</p>
   </details>
  </>}
 </section>
}
