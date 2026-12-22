import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {replica,request,team,revKey,dirtyKey} from './session81'
import {area} from './sesion'
import {api} from './api'
import {stage} from './stage91'
export function Readiness({d,excel,issues}){
 const [error,E]=useState('')
 async function verificar(e,index){
  e.preventDefault()
  const qty=Number(new FormData(e.currentTarget).get('qty'))
  try{await api('/api/conciliar',{method:'POST',body:JSON.stringify({index,qty})});E('')}catch(err){E(err.message)}
 }
 const result=stage(d),proposal=result
 const pending=result.issues.length+excel.total+issues.length
 const [limit,L]=useState(5)
 const report={version:'11.2',revision:team?sessionStorage.getItem(revKey):null,local:!!replica||!team||!!sessionStorage.getItem(dirtyKey),
  fecha:new Date().toISOString(),alcance:'Ensayo parcial de materiales y stock. No autoriza despliegue.',materiales:d.mats.length,
  propuesta:{tipos:['perfil','vidrio','acrilico'],materiales:proposal.materials.length,saldos:proposal.stock.length,observaciones:proposal.issues},proyectados:result.materials.length,saldos:result.stock.length,observaciones:result.issues,cruces:issues,
  excel:excel.total,pendiente:['Validación operativa por área','Recuperación fuera del entorno de prueba']}
 function download(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  a.download='informe-ensayo-v112.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }
 return <>{team&&!replica&&<Control95 pendientes={issues.length+excel.total}/>}{(d.review94||[]).map((x,i)=>!d.resolved94?.[i]&&<section key={i} className="panel90">
 <h2>Verificar {x.nombre} · {x.color||'sin color'}</h2>
 <p>Equipo {x.actual??'sin conteo'} · Piloto {x.piloto}. Si el conteo físico difiere del saldo, <Link to={'/almacen/'+x.mid}>actualiza la ficha</Link> antes de confirmar.</p>
 <form className="alta94" onSubmit={e=>verificar(e,i)}><label>Conteo físico<input required type="number" step="any" min="0" name="qty"/></label><button className="go90">Verificar y cerrar</button></form></section>)}
 {error&&<p role="alert">{error}</p>}<section className="panel90"><div className="spread90"><h2>Compatibilidad de materiales</h2><button className="light90" onClick={download}>Descargar informe</button></div>
 <p>{report.local?'Copia local':'Versión '+report.revision} · {pending?'Requiere revisión':'Pendiente de validación en entorno aislado'}</p>
 <div className="member90"><b>{result.materials.length} de {d.mats.length} materiales compatibles</b><b>{result.stock.length} saldos proyectados</b><b>{result.issues.length} observaciones de esquema</b></div>
 <div className="member90"><div><b>Con perfil, vidrio y acrílico</b><small>Tipos admitidos en la candidata</small></div><b>{proposal.materials.length} materiales · {proposal.stock.length} saldos</b></div>
 <p>Simulación en memoria. La melamina pasa a tablero y conserva las planchas. Los perfiles quedan separados. No se escriben datos ni se trasladan adjuntos.</p>
 {result.issues.slice(0,limit).map((x,i)=><Link className="line90" key={i} to={'/almacen/'+x.id}><span>{x.name}<small>{x.message}</small></span>→</Link>)}
 {limit<result.issues.length&&<button className="light90" onClick={()=>L(limit+20)}>Ver más observaciones</button>}</section></>
}
export function Activity(){
 const [log,set]=useState(null),[q,Q]=useState(''),[err,E]=useState(''),[limit,L]=useState(10)
 async function refresh(){
  E('')
  try{set(await request('activity'))}catch(e){E(e.message)}
 }
 useEffect(()=>{if(team&&area==='admin')void refresh()},[])
 if(!team||area!=='admin')return null
 const rows=(log?.events||[]).filter(x=>[x.by,...x.modules,...x.changes,String(x.rev)].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 return <section className="box access90"><div className="spread90"><h2>Actividad del equipo</h2><button className="light90" onClick={refresh}>Actualizar historial</button></div>
 <p>Últimas 250 versiones guardadas desde V9.1 · hora de Lima</p>
 <input type="search" className="pick w-full" placeholder="Buscar usuario, módulo o versión" aria-label="Filtrar actividad" value={q} onChange={e=>{Q(e.target.value);L(10)}}/>
 {err?<p role="alert">{err}</p>:!log?<p>Consultando…</p>:!rows.length?<p>Sin registros para mostrar.</p>:rows.slice(0,limit).map(x=><div key={x.rev} className="member90"><div><b>V{x.rev} · {x.by}</b><small>{new Date(x.at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</small></div><div>{x.modules.join(' · ')}{x.changes.map(c=><small key={c}>{c}</small>)}</div></div>)}
 {rows.length>limit&&<button className="light90" onClick={()=>L(limit+20)}>Ver más actividad</button>}</section>
}

function Control95({pendientes}){
 const [result,R]=useState(null),[busy,B]=useState(false),[error,E]=useState('')
 const [copia,C]=useState(null)
 async function guardar(){
  B(true);E('');C(null)
  try{C(await request('copia96',{crear:true}))}catch{E('No se pudo verificar el respaldo completo. Revisa los adjuntos y vuelve a intentarlo.')}finally{B(false)}
 }
 const pendiente=!!sessionStorage.getItem(dirtyKey)
 async function verificar(){
  B(true);E('');R(null);C(null)
  try{R(await request('control95'))}catch(e){E(e.message+' · No se pudo verificar la copia.')}finally{B(false)}
 }
 const vigente=result&&!pendiente&&Number(sessionStorage.getItem(revKey))===result.revision
 return <section className="panel90 control95">
 <div className="spread90"><h2>Control del piloto</h2><button className="go90" disabled={busy||pendiente} onClick={verificar}>{busy?'Verificando…':'Verificar copia'}</button></div>
 <p>La última copia se restaura en memoria y se contrasta con la base relacional de pruebas. Se conservan hasta cinco versiones con referencias a los adjuntos.</p>
 <div role="status">{pendiente?'Espera a que se guarden los cambios.':error||(!result?'Verificación pendiente':!vigente?'La versión cambió. Sincroniza y vuelve a verificar.':'Copia verificada · Versión '+result.revision+' · '+result.copias+' de 5 copias guardadas')}</div>
 {vigente&&<><div className="metricas95">{[[result.conteo.material,'Materiales'],[result.conteo.stock,'Saldos'],[result.extras.Herramientas,'Herramientas'],[result.conteo.pedido,'Pedidos'],[result.conteo.modelo,'Productos'],[result.conteo.item_proyecto,'Órdenes']].map(([n,t])=><div key={t}><b>{n}</b>{t}</div>)}</div>
 {result.auditoria&&<p>{result.auditoria.sinConteo} sin conteo · {result.auditoria.excel.total} revisiones del Excel · {result.lineasConciliadas} líneas de pedido conciliadas · {result.conteo.despacho} registros de despacho</p>}
 <p>{result.movimientos} movimientos · {result.diferencias} diferencias de saldo</p><p>{result.migraciones} migraciones · {result.rutas} rutas verificadas · {result.reversion?'Ensayo revertido':'Revisar reversión'}</p>
 <p>{Object.keys(result.extensiones).length} tablas adicionales verificadas · {result.extensiones.ficha} fichas · {result.extensiones.bom} líneas de materiales · {result.extensiones.planta} eventos de planta</p>
 <div className="respaldo96"><div><strong>Respaldo privado con adjuntos</strong><p>Guarda el inventario y sus archivos en el almacén de pruebas. Comprueba la recuperación sin reemplazar los datos actuales.</p></div>
 <button className="light90" disabled={busy} onClick={guardar}>{busy?'Procesando…':'Crear respaldo'}</button></div>
 {copia&&<p role="status">{copia.revision===result.revision&&copia.recuperada?'Recuperación verificada':'El equipo cambió de versión'} · V{copia.revision} · {copia.archivos} archivos · <small>{copia.referencia}</small></p>}
 {result.avisos.map(x=><p key={x}>{x}</p>)}</>}
 <p><strong>{pendientes} revisiones de datos abiertas</strong> · La salida oficial requiere validar usuarios, archivos y recuperación externa.</p>
 </section>
}
