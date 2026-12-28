const etiquetas={ventas:'Ventas',diseno:'Diseño',coordinacion:'Coordinación',planta:'Planta',almacen:'Almacén',compras:'Compras',contabilidad:'Contabilidad',gerencia:'Gerencia',admin:'Administración'}
export function Control108({informe}){
 if(!informe)return null
 const {oficial:o,piloto:p,recuperados}=informe
 return <>
 <h3>Usuarios y permisos</h3>
 <p>Base oficial · {o.usuarios} usuarios · {o.sinCuenta} sin cuenta vinculada · {o.desconocidos} con rol desconocido</p>
 <p>{o.incompletos} fichas incompletas · {o.duplicados} grupos de correos repetidos</p>
 <details><summary>Permisos por rol oficial</summary>
 {o.permisos.map(x=><details key={x.rol}><summary>{etiquetas[x.rol]} · {x.usuarios} usuarios</summary>
 <p>{x.precios?'Puede ver precios':'Sin acceso a precios'}</p>
 <ul>{x.acciones.map(a=><li key={a}>{a.split('.').reverse().join(' ')}</li>)}</ul></details>)}
 </details>
 <p>Piloto · {p.activas} cuentas activas · {p.suspendidas} suspendidas. La prueba de cada puesto se registra por separado.</p>
 <h3>Archivos y recuperación</h3>
 <p>Base oficial · {o.verificados} de {o.archivos} archivos verificados · {o.vinculados} vinculados a registros</p>
 <p>{o.noLeidos} sin lectura · {o.inconsistentes} con tipo o tamaño incorrecto · {o.sinUrl} sin URL</p>
 <p>Piloto · {recuperados} adjuntos recuperados junto con la revisión {informe.revision}.</p>
 <p><strong>Pase pendiente.</strong> Aún se requiere el respaldo completo del entorno oficial y su restauración aislada.</p>
 </>
}
