import {useEffect,useState} from 'react'
import {team,session,request,storage,key,ticket,revKey,dirtyKey} from './session81'
import {Link} from 'react-router-dom'
import {seed} from './api'
const rev=()=>Number(sessionStorage.getItem(revKey)||0)
const dirty=()=>!!sessionStorage.getItem(dirtyKey)
function replace(r){
 sessionStorage.setItem('eo:81:work',JSON.stringify(r.data||seed(false)))
 sessionStorage.setItem(revKey,String(r.rev))
 sessionStorage.removeItem(dirtyKey)
}
function exit(){
 if(dirty()&&!confirm('Quedan cambios sin sincronizar. ¿Descartar esta copia de la pestaña?'))return
 for(const name of [ticket,'eo:81:work',revKey,dirtyKey])sessionStorage.removeItem(name)
 location.reload()
}
export function Connection(){
 const [msg,set]=useState(team?'Comprobando versión…':'Modo local')
 useEffect(()=>{
 if(!team)return
 let busy=false,conflict=false
 async function sync(){
 if(busy||conflict||!sessionStorage.getItem(ticket))return
 busy=true
 try{
 const copy=storage.getItem(key)
 if(dirty()){
 set('Guardando…')
 const r=await request('state',{rev:rev(),data:JSON.parse(copy)})
 sessionStorage.setItem(revKey,String(r.rev))
 if(copy===storage.getItem(key))sessionStorage.removeItem(dirtyKey)
 }else{
 const head=await request('head')
 if(head.rev!==rev()){
 if(document.querySelector('dialog[open],input:focus,textarea:focus,form:focus-within')){set('Hay cambios remotos');return}
 const r=await request('state')
 if(!dirty()&&copy===storage.getItem(key)){
 replace(r);window.dispatchEvent(new Event('received'))
 }
 }
 }
 set(dirty()?'Cambios pendientes':'Versión '+rev()+' · sincronizada')
 }catch(e){conflict=e.status===409;set(e.message+' · '+(dirty()?'cambios sin enviar':'sin actualizar'))}
 finally{busy=false}
 }
 const onSave=()=>{set('Pendiente de sincronizar');void sync()}
 const prevent=e=>{if(dirty()){e.preventDefault();e.returnValue=true}}
 window.addEventListener('beforeunload',prevent)
 window.addEventListener('saved',onSave)
 const timer=setInterval(sync,12000);void sync()
 return()=>{clearInterval(timer);window.removeEventListener('saved',onSave);window.removeEventListener('beforeunload',prevent)}
 },[])
 return <div className="note8"><Link to="/equipo">Equipo →</Link> · {team?session.id+' · ':''}{msg} · Pruebas</div>
}
function PersonalKey(){
 const [pair,save]=useState(null),[message,notify]=useState('')
 const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
 async function create(){
  try{
   const secret=hex(crypto.getRandomValues(new Uint8Array(32)))
   const digest=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret)))
   save({secret,digest})
  }catch{notify('Abre la página en un navegador con conexión HTTPS.')}
 }
 async function copy(value,label){
  try{await navigator.clipboard.writeText(value);notify(label+' copiada.')}
  catch{notify('No se pudo copiar. Selecciona el contenido del campo manualmente.')}
 }
 return <details className="box"><summary style={{cursor:'pointer'}}>Crear mi clave de pruebas</summary>
 <p>La clave se genera en este dispositivo. Solo el administrador puede activar el acceso.</p>
 {!pair?<button className="sub" onClick={create}>Generar clave personal</button>:<>
 <p><b>1. Guarda la clave en tu gestor de contraseñas.</b> Se pierde al salir de esta página. No la compartas.</p>
 <label>Clave privada<input className="pick" style={{width:'100%',boxSizing:'border-box'}} type="password" readOnly autoComplete="off" value={pair.secret}/></label>
 <button className="sub" onClick={()=>copy(pair.secret,'Clave privada')}>Copiar clave privada</button>
 <p><b>2. Envía solo la huella al administrador.</b> Cuando se active tu acceso, entra con la clave privada.</p>
 <label>Huella SHA-256<input className="pick" style={{width:'100%',boxSizing:'border-box'}} readOnly value={pair.digest}/></label>
 <button className="action" onClick={()=>copy(pair.digest,'Huella')}>Copiar huella para activar</button>
 </>}
 <p role="status">{message}</p></details>
}
export function Team(){
 const [info,set]=useState(null),[msg,say]=useState(''),[loading,wait]=useState(false)
 useEffect(()=>{request('status').then(set).catch(e=>say(e.message))},[])
 async function enter(e){
 e.preventDefault()
 const token=String(new FormData(e.currentTarget).get('key')).trim().toLowerCase()
 if(!/^[a-f0-9]{64}$/.test(token)){say('La clave privada debe tener 64 caracteres hexadecimales. Comprueba que la copiaste completa.');return}
 wait(true)
 try{
 const user=await request('me',undefined,token)
 const r=await request('state',undefined,token)
 replace(r)
 sessionStorage.setItem(ticket,JSON.stringify({...user,token,active:true}))
 location.href='/#/almacen';location.reload()
 }catch(e){say(e.message)}finally{wait(false)}
 }
 async function refresh(){
 if(dirty()&&!confirm('Esto descartará los cambios de esta pestaña. Guarda una copia local antes de continuar. ¿Descartar?'))return
 try{const r=await request('state');replace(r);location.reload()}catch(e){say(e.message)}
 }
 return <section className="v6"><h1>Equipo y sincronización</h1>
 <p className="desc">V8.1 · Entorno de pruebas independiente. El inventario local y el compartido se mantienen separados.</p>
 <div className="box"><h2>Configuración de pruebas</h2>
 {info?Object.entries({sql:'Inventario · Turso',files:'Adjuntos · Blob privado',users:'Acceso individual',images:'Imágenes · Serper'}).map(([k,t])=><div key={k} className="v6line"><b>{t}</b><span>{info[k]?(k==='sql'||k==='files'?'Conectado':'Configurado'):'Pendiente'}</span></div>):'Consultando…'}</div>
 {team?<div className="box"><h2>{session.id} · {session.role}</h2>
 <p>Los cambios se envían automáticamente. La copia en esta pestaña se comprueba cada 12 segundos.</p>
 <div className="v6actions"><button className="sub" onClick={refresh}>Recuperar versión del equipo</button><button className="sub" onClick={()=>{
 const url=URL.createObjectURL(new Blob([storage.getItem(key)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='respaldo-v81.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
 }}>Descargar copia sin adjuntos</button><button className="sub" onClick={exit}>Cerrar sesión</button></div></div>:
 info?.users&&info?.sql?<form className="box vform" onSubmit={enter}><h2>Inventario compartido</h2><label>Clave privada de pruebas<input name="key" type="password" autoComplete="current-password" autoCapitalize="none" spellCheck={false} aria-describedby="key-help" required/></label><p id="key-help">Pega la clave privada que guardaste al crear tu acceso. La huella SHA-256 solo sirve para la activación.</p><button disabled={loading} className="action">Entrar al inventario compartido</button></form>:<p className="box">El acceso compartido requiere una base de prueba y usuarios configurados. Puedes seguir trabajando en este navegador.</p>}
 {!team&&<PersonalKey/>}
 <p role="alert">{msg}</p><Link to="/almacen">← Volver al catálogo</Link></section>
}
export function SearchImage({term,select}){
 const [items,set]=useState([]),[msg,say]=useState(''),[q,query]=useState(term)
 if(!team||session.role==='consulta')return null
 return <details><summary>Buscar referencia con Serper</summary><p>Solo se enviará el texto de búsqueda. Verifica el modelo y la autorización de uso.</p>
 <input className="pick" value={q} onChange={e=>query(e.target.value)}/><button className="sub" onClick={async()=>{
 try{say('Buscando…');const r=await request('images',{q});set(r.items);say(r.items.length?'Selecciona una referencia':'Sin imágenes compatibles')}catch(e){say(e.message)}
 }}>Buscar</button><p>{msg}</p>
 {items.map(i=><button className="sub" key={i.url} onClick={()=>select(i)}><img referrerPolicy="no-referrer" src={i.url} width="84" alt={i.title}/>{i.source}</button>)}</details>
}
