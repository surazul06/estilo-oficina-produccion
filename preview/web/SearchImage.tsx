import {useEffect,useState} from 'react'
import {session,team,request} from './session81'

const cache=new Map()
export const errors={
 key:'Serper rechazó la clave. Revisa la conexión de pruebas.',
 credits:'El saldo de Serper se agotó.',
 quota:'Serper alcanzó su límite. Espera antes de volver a buscar.',
 provider:'Serper no respondió correctamente. Intenta más tarde.',
 invalid:'Esta miniatura ya no está disponible. Elige otra imagen.',
 save:'No se pudo guardar en el almacén privado. Inténtalo de nuevo.'
}
export async function lookup(q){
   const id=q.trim().toLowerCase()
   let r=cache.get(id)
   if(!r||r.until<Date.now()){
    r=await request('images',{q:q.trim()})
    if(r.error)throw Error(errors[r.error]||errors.provider)
    if(cache.size>=40)cache.delete(cache.keys().next().value)
    cache.set(id,{...r,until:Date.now()+300000})
   }
   return r.items
}
export function SearchImage({term,select,replace}){
 const [items,set]=useState([]),[msg,say]=useState(''),[q,query]=useState(term.slice(0,150))
 const [enabled,enable]=useState(null),[busy,wait]=useState(false),[choice,pick]=useState(null)
 useEffect(()=>{if(team&&session.role!=='consulta')request('status').then(r=>enable(r.images&&r.files)).catch(()=>enable(false))},[])
 if(!team||session.role==='consulta'||enabled===null)return null
 if(!enabled)return <p className="muted82">La búsqueda requiere Serper y almacenamiento privado. Puedes subir una foto del producto.</p>
 async function find(e){
  e.preventDefault()
  if(busy||!q.trim())return
  wait(true);pick(null);say('Buscando referencias…');set([])
  try{
   const r={items:await lookup(q)}
   set(r.items)
   say(r.items.length?'Elige una imagen para revisar su origen.':'Sin imágenes compatibles. Prueba con la marca o las medidas.')
  }catch(e){say(e.message)}finally{wait(false)}
 }
 async function save(){
  if(!choice||busy)return
  if(replace&&!confirm('¿Sustituir la foto actual por esta referencia?'))return
  wait(true);say('Guardando en el almacén privado…')
  try{
   const r=await request('images',{action:'save',url:choice.url})
   if(!r.archivoId)throw Error(errors[r.error]||errors.save)
   await select({...choice,archivoId:r.archivoId})
   say('Referencia vinculada. Comprueba el estado de sincronización.')
  }catch(e){say(e.message)}finally{wait(false)}
 }
 return <details className="search82" open={!replace}>
 <summary>Buscar imagen con Serper</summary>
 <p>Solo se envía el texto de búsqueda. Comprueba las medidas, el modelo y el permiso de uso.</p>
 <form onSubmit={find}><input className="pick" type="search" aria-label="Producto para Serper" required maxLength={150} disabled={busy} value={q} onChange={e=>{query(e.target.value);set([]);pick(null);say('')}}/>
 <button className="action" disabled={busy||!q.trim()}>Buscar</button></form>
 <p role="status">{msg}</p>
 <div className="results82">{items.map(i=><button key={i.url} type="button" disabled={busy} aria-pressed={choice===i} onClick={()=>{pick(i);say('')}}>
 <img referrerPolicy="no-referrer" loading="lazy" src={i.url} alt={i.title} onError={e=>{e.currentTarget.closest('button').disabled=true;if(choice===i)pick(null)}}/>
 <span>{i.source}</span></button>)}</div>
 {choice&&<div className="selected82"><img src={choice.url} referrerPolicy="no-referrer" alt={choice.title}/><b>{choice.title}</b>
 {choice.page&&<a href={choice.page} target="_blank" rel="noopener noreferrer">Ver fuente · {choice.source} ↗</a>}
 <small>Se guardará una miniatura privada como referencia pendiente de verificación.</small>
 <button className="action" type="button" disabled={busy} onClick={save}>Guardar referencia</button></div>}
 </details>
}
