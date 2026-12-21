import {useState} from 'react'
import {Link,Navigate} from 'react-router-dom'
import {area} from './sesion'
import {db,totals} from './api'
import {team,replica,request,revKey,dirtyKey} from './session81'
import {inspect} from './overview90'
import {resumen100} from '../server/piloto100.mjs'
import './control100.css'
const checks=[
 ['almacen','Almacén','Verificar saldos, retazos y reservas contra el conteo físico.','/almacen'],
 ['compras','Compras','Contrastar una orden, recepción y pago con sus comprobantes.','/pedidos'],
 ['producto','Productos','Confirmar la revisión de la ficha y la lista de materiales.','/productos'],
 ['planta','Producción y Planta','Seguir una OP desde su preparación hasta el cierre del último turno.','/gantt'],
 ['finanzas','Conciliación financiera','Contrastar cada proyecto con sus documentos en soles sin IGV.','/rentabilidad'],
 ['movil','Celulares','Probar navegación, registro y avisos en iPhone y Android físicos.','/alertas'],
 ['accesos','Accesos simultáneos','Revisar permisos y cambios concurrentes con las cuentas del equipo.','/equipo'],
 ['respaldo','Recuperación','Comprobar la recuperación independiente del inventario y adjuntos.','/revision']
]
const nombres=Object.fromEntries(checks.map(([id,t])=>[id,t]))
const soles=n=>n==null?'Pendiente':n.toLocaleString('es-PE',{style:'currency',currency:'PEN'})
const fecha=iso=>new Date(iso).toLocaleString('es-PE',{timeZone:'America/Lima'})
export default function Control(){
 const [open,O]=useState(''),[busy,B]=useState(false),[err,E]=useState('')
 if(area!=='admin')return <Navigate to="/inicio" replace/>
 if(!team||replica)return <main className="hub90"><h1>Control del piloto</h1><p>Las revisiones requieren una sesión de Administración en el equipo de pruebas.</p><Link className="mas98" to="/equipo">Ir a mi sesión →</Link></main>
 const d=db(),rev=Number(sessionStorage.getItem(revKey)),dirty=!!sessionStorage.getItem(dirtyKey)
 const {corte,proyectos}=resumen100(d,rev)
 totals(d)
 const {issues,excel}=inspect(d),pendientes=issues.length+excel.total
 const hist=(d.piloto100||[]).slice().reverse()
 const filas=checks.flatMap(([id,t,desc,url])=>(id==='finanzas'&&proyectos.length?proyectos:[null]).map(p=>{
  const last=hist.find(x=>x.corte===corte&&x.area===id&&x.clave===p?.clave)
  return {id,t,desc,url:url+(p?'?proyecto='+encodeURIComponent(p.clave):''),p,last,k:id+(p?.clave||'')}
 }))
 const ok=filas.filter(x=>x.last?.estado==='conforme').length,obs=filas.filter(x=>x.last?.estado==='observado').length
 async function registrar(e,row){
  e.preventDefault()
  if(busy||sessionStorage.getItem(dirtyKey)||rev!==Number(sessionStorage.getItem(revKey)))return E('Espera la sincronización y vuelve a abrir el control.')
  const f=new FormData(e.currentTarget)
  B(true);E('')
  try{
   await request('piloto100',{area:row.id,rev,nota:f.get('nota'),estado:f.get('estado'),...(row.p&&{clave:row.p.clave,venta:Number(f.get('venta')),costo:Number(f.get('costo'))})})
   O('');setTimeout(()=>window.dispatchEvent(new Event('retry82')),100)
  }catch(e){E(e.status===409?'El equipo cambió los datos. Copia tu nota, cierra la revisión y actualiza antes de reintentar.':e.message)}
  finally{B(false)}
 }
 function descargar(){
  const informe={version:'10.0',entorno:'Pruebas',rev,corte,fecha:new Date().toISOString(),produccionAutorizada:false,excel:excel.total,cruces:issues.length,controles:filas.map(x=>({control:x.t,proyecto:x.p,estado:x.last?.estado||'pendiente'})),historial:hist}
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(informe,null,2)],{type:'application/json'}))
  a.download='piloto-v100-r'+rev+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 return <main className="hub90 g98 piloto100"><header><div><small>ADMINISTRACIÓN · CORTE {corte} · LIMA</small><h1>Control del piloto</h1></div><button className="light90" onClick={descargar} disabled={dirty||busy}>Descargar acta privada ↓</button></header>
 <section className="estado100"><div><small>CONTROLES CONFORMES</small><h2>{ok} de {filas.length}</h2><progress value={ok} max={filas.length}/></div>
 <div><strong>{dirty?'Cambios sin sincronizar':ok===filas.length&&!pendientes?'Listo para revisión del equipo':'Validación en curso'}</strong>
 <p>{obs} observados · {filas.length-ok-obs} pendientes · <Link to="/revision">{pendientes} incidencias de datos →</Link></p>
 <small>Cada cambio operativo inicia un nuevo corte. Las revisiones anteriores se conservan. El despliegue oficial requiere autorización.</small></div></section>
 <h2>Revisión por área</h2>
 {filas.map(row=>{
 const {id,k,t,p,desc,url,last}=row,blocked=id==='finanzas'&&p?.utilidad==null
 return <section className="panel90" key={k}><div className="linea100"><div><small className={last?.estado||''}>{last?.estado||'Pendiente'}</small><h3>{t}{p?' · '+p.nombre:''}</h3><p>{desc}</p></div>
 <div><Link className="mas98" to={url}>Abrir módulo →</Link>{!blocked&&<button className="light90" disabled={dirty||busy} onClick={()=>{O(k===open?'':k);E('');if(open===k)setTimeout(()=>window.dispatchEvent(new Event('retry82')),100)}}>{k===open?'Cerrar':last?'Revisar de nuevo':'Registrar revisión'}</button>}</div></div>
 {blocked&&<p>Falta una orden con presupuesto, costos y turnos cerrados.</p>}
 {p&&<p>Venta {soles(p.venta)} · Costo {soles(p.costo)} · Utilidad {soles(p.utilidad)}</p>}
 {last&&<p role="status">{last.by} · {fecha(last.at)} · {last.nota}{p&&' · Diferencia de venta '+soles(last.difVenta)+' · Diferencia de costo '+soles(last.difCosto)}</p>}
 {open===k&&<form data-draft84="true" onSubmit={e=>registrar(e,row)}>
 {p&&<><label>Venta documentada<input name="venta" required type="number" min="0" step=".01"/></label><label>Costo documentado<input name="costo" required type="number" min="0" step=".01"/></label><p>Una diferencia entre sistema y documento se registra como observación automáticamente.</p></>}
 <label>Resultado<select name="estado" required><option value="">Seleccionar resultado</option><option value="observado">Observado</option><option value="conforme">Conforme</option></select></label>
 <label>Evidencia o incidencia<input name="nota" required minLength={4} maxLength={300} placeholder="Documento o detalle verificado"/></label>
 <button className="go90" disabled={busy||dirty}>Guardar revisión</button>{err&&<p role="alert">{err}</p>}</form>}</section>
 })}
 <details className="panel90"><summary>Historial de revisiones · {hist.length}</summary>{hist.map(x=><p key={x.rev}>Corte {x.corte} · {fecha(x.at)} · {x.by} · {nombres[x.area]} {x.nombre} · {x.estado} · {x.nota}</p>)}</details></main>
}
