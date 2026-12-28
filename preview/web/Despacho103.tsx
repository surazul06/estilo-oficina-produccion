import {useState} from 'react'
import {puede} from '../../src/domain/permisos'
import {despacho103} from '../server/despacho103'
import {rol} from './sesion'

export function Despacho103({d,o,run}){
 const r=despacho103(d,o)
 const [ocupado,bloquear]=useState(false)
 async function enviar(datos){
  if(ocupado)return
  bloquear(true)
  try{await run('despachar',datos)}finally{bloquear(false)}
 }
 return <details className="box85" style={{marginBlock:'12px',overflowWrap:'anywhere'}}>
  <summary style={{cursor:'pointer',fontWeight:650}}>Despacho al cliente · {r.cantidad?r.despachadas+' de '+r.cantidad:'Sin lote'}</summary>
  {!r.cantidad?<>
   <p>Administración debe confirmar las unidades del lote según la orden original.</p>
   {rol==='admin'&&<form className="fields85" onSubmit={e=>{
    e.preventDefault()
    const cantidad=Number(new FormData(e.currentTarget).get('cantidad'))
    if(confirm('¿Confirmar '+cantidad+' unidades para '+o.code+'? La cantidad quedará fija.'))run('lote',{cantidad})
   }}><label>Unidades del lote<input type="number" name="cantidad" min="1" max="1000000" inputMode="numeric" required/></label>
   <button className="primary85">Confirmar lote</button></form>}
  </>:<>
   {o.lote104&&<p>Lote manual · {r.cantidad} unidades · {o.lote104.by}</p>}
   <p>{r.listas} terminadas · {r.pendientes} pendientes de despacho</p>
   {!o.closed?<p>Cierra la preparación de materiales antes de despachar.</p>:r.pendientes>0&&<p>Avance de Planta · {r.finales.map(f=>f.nombre+' '+f.terminadas).join(' · ')}</p>}
   {puede(rol,'despacho.registrar')&&r.disponibles>0&&
    <form key={r.eventos.length} style={{display:'grid',gap:10}} onSubmit={e=>{
     e.preventDefault()
     const f=new FormData(e.currentTarget),cantidad=Number(f.get('cantidad'))
     if(confirm('¿Despachar '+cantidad+' unidades de '+o.code+' al cliente?'))enviar({cantidad,documento:String(f.get('guia')).trim()})
    }}>
     <label>Unidades a despachar · {r.disponibles} disponibles<input name="cantidad" type="number" required min="1" max={r.disponibles} step="1" inputMode="numeric" defaultValue={r.disponibles}/></label>
     <label>Guía de remisión (opcional)<input name="guia" maxLength={100}/></label>
     <button className="primary85" disabled={ocupado}>Registrar despacho</button>
    </form>}
   {r.pendientes===0&&<p className="ok86">Despacho completo</p>}
   {r.eventos.filter(x=>!x.anula).map(x=>{
    const a=r.eventos.find(y=>y.anula===x.id)
    return <article key={x.id} style={{marginTop:12}}>
     <b>{x.cantidad} ud. · {x.documento||'Sin guía'}</b>
     <p>{new Date(x.at).toLocaleString('es-PE',{timeZone:'America/Lima'})} · {x.by}</p>
     {a?<p>Anulado por {a.by} · {a.motivo}</p>:rol==='admin'&&<button className="soft85" disabled={ocupado} onClick={()=>{
      const motivo=prompt('Motivo de anulación del despacho (máximo 200 caracteres)')?.trim()
      if(motivo&&motivo.length<=200)enviar({anula:x.id,motivo})
     }}>Anular despacho</button>}
    </article>
   })}
  </>}
 </details>
}
