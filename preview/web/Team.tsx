import {replica} from './session81'
import {AbrirReplica,Banda,Control} from './Replica92'
import {useEffect,useState} from 'react'
import {team,session,request,storage,key,ticket,revKey,dirtyKey} from './session81'
import {Puestos105} from './Puestos105'
import {Access} from './Access90'
import {Link} from 'react-router-dom'
import {seed} from './api'
const rev=()=>Number(sessionStorage.getItem(revKey)||0)
const dirty=()=>!!sessionStorage.getItem(dirtyKey)
function replace(r){
 if(session&&r.area&&r.area!==(session.area||session.role)){
  sessionStorage.setItem(ticket,JSON.stringify({...session,area:r.area}))
  location.reload()
 }
 sessionStorage.setItem('eo:81:work',JSON.stringify(r.data||seed(false)))
 sessionStorage.setItem(revKey,String(r.rev))
 sessionStorage.removeItem(dirtyKey)
}
async function exit(){
 if(dirty()&&!confirm('Quedan cambios sin sincronizar. ¿Descartar esta copia de la pestaña?'))return
 try{await request('sesion94',{action:'salir'})}catch{}
 for(const name of [ticket,'eo:81:work',revKey,dirtyKey])sessionStorage.removeItem(name)
 location.reload()
}
export function Connection({sample}){
 if(replica)return <Banda/>
 const [ok,confirmSync]=useState(false)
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
 if(head.rev!==rev()&&!dirty()){
 if(document.querySelector('dialog[open],[data-draft84=true],.photos83[data-draft=true],input:focus,textarea:focus,form:focus-within')){confirmSync(false);set('Hay cambios remotos');return}
 const r=await request('state')
 if(!dirty()&&copy===storage.getItem(key)){
 replace(r);window.dispatchEvent(new Event('received'))
 }
 }
 }
 if(dirty())setTimeout(sync,250)
 confirmSync(!dirty());set(dirty()?'Cambios pendientes':'Versión '+rev()+' · sincronizada')
  }catch(e){
 if(!dirty()&&[401,403].includes(e.status)){
  for(const name of [ticket,'eo:81:work',revKey,dirtyKey])sessionStorage.removeItem(name)
  location.hash='/equipo';location.reload();return
 }
 confirmSync(false);conflict=e.status===409;set(e.message+' · '+(dirty()?'cambios sin enviar':'sin actualizar'))}
 finally{busy=false}
 }
 const onSave=()=>{if(conflict)return;confirmSync(false);set('Guardando en la nube…');void sync()}
 const offline=()=>{confirmSync(false);set('Sin conexión · conserva esta pestaña abierta')}
 window.addEventListener('offline',offline);window.addEventListener('online',sync)
 const prevent=e=>{if(dirty()){e.preventDefault();e.returnValue=true}}
 window.addEventListener('beforeunload',prevent)
 window.addEventListener('saved',onSave)
 window.addEventListener('retry82',sync);const visible=()=>{if(!document.hidden||dirty())void sync()};document.addEventListener('visibilitychange',visible);const timer=setInterval(visible,12000);void sync()
 return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visible);window.removeEventListener('offline',offline);window.removeEventListener('online',sync);window.removeEventListener('retry82',sync);window.removeEventListener('saved',onSave);window.removeEventListener('beforeunload',prevent)}
 },[])
 const synced=team&&ok&&!dirty()
 return <div className={'sync82 '+(synced?'ready':team?'wait':'local')}>
 <span className="dot82" aria-hidden="true"/><div role="status"><strong>{team?(synced?'Guardado en la nube':'Equipo de prueba'):sample?'Demostración':'Solo en este navegador'}</strong>
 <span>{team?session.id+' · '+msg:sample?'Datos de ejemplo · Sin sincronización':'Copia local · Sin sincronización'}</span></div>
 {team&&!synced&&!msg.includes('Guardando')&&!msg.includes('otra persona')&&!msg.includes('Comprobando')&&<button onClick={()=>window.dispatchEvent(new Event('retry82'))}>Reintentar</button>}
 {msg.includes('otra persona')&&<Link to="/equipo">Resolver conflicto →</Link>}
 <Link to="/equipo">{team?'Sesión de prueba':'Entrar al equipo'} →</Link></div>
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
function Comprobar109(){
 const [resultado,set]=useState(''),[pendiente,espera]=useState(false)
 async function probar(){
  espera(true)
  try{
   const [r,inventario]=await Promise.all([request('puente112'),request('inventario115')])
   if(inventario.rev!==r.revision||inventario.mats.length!==r.conteos.materiales)throw Error('La revisión cambió. Vuelve a verificar el acceso.')
   const c=r.conteos
   set('Revisión '+r.revision+' · '+r.rol+' · '+c.materiales+' materiales · '+c.modelos+' modelos · '+c.proyectos+' proyectos · '+c.pedidos+' pedidos · '+c.herramientas+' herramientas · '+r.extensiones+' tablas adicionales verificadas')
  }catch(e){set(e.message)}finally{espera(false)}
 }
 return <div className="box"><h2>Conexión con la API oficial</h2><p>La interfaz y la API de equipo usan la misma sesión y revisión. Los datos de producción permanecen aislados.</p><button className="sub" disabled={pendiente} onClick={probar}>{pendiente?'Verificando…':'Verificar acceso'}</button><p role="status">{resultado}</p></div>
}
export function Team(){
 if(replica)return <Control/>
 const [info,set]=useState(null),[msg,say]=useState(''),[loading,wait]=useState(false)
 useEffect(()=>{request('status').then(set).catch(e=>say(e.message))},[])
 async function enter(e){
 e.preventDefault()
 const token=String(new FormData(e.currentTarget).get('key')).trim().toLowerCase()
 if(!/^[a-f0-9]{64}$/.test(token)){say('La clave privada debe tener 64 caracteres hexadecimales. Comprueba que la copiaste completa.');return}
 wait(true)
 try{
 const user=await request('sesion94',{action:'entrar'},token)
 const r=await request('state')
 replace(r)
 sessionStorage.setItem(ticket,JSON.stringify({...user,area:r.area||user.role,active:true}))
 const next=sessionStorage.getItem('eo:return82')
 sessionStorage.removeItem('eo:return82')
 location.hash=next==='excel'?'/almacen/importaciones':'/inicio';location.reload()
 }catch(e){say(e.message)}finally{wait(false)}
 }
 async function refresh(){
 if(dirty()&&!confirm('Esto descartará los cambios de esta pestaña. Guarda una copia local antes de continuar. ¿Descartar?'))return
 try{const r=await request('state');replace(r);location.reload()}catch(e){say(e.message)}
 }
 return <section className="v6"><h1>Equipo y sincronización</h1>
 {info?.modo==='local'?<section className="box"><h2>Revisión local · V11.5</h2>
 <p>Los cambios de esta vista solo se guardan en este navegador. Para consultar el inventario compartido y guardar cambios en el equipo, abre la versión conectada.</p>
 <a className="action" href={info.equipo} target="_blank" rel="noopener noreferrer">Abrir V11.5 conectada ↗</a>
 </section>:<p className="desc">V11.5 · Entorno de pruebas. Al entrar, todos los módulos trabajan con la misma versión del equipo.</p>}
 {team&&session.role==='admin'&&<AbrirReplica/>}
 {team&&!replica&&<Puestos105/>}
 {team&&<Access/>}
 {team&&!replica&&<Comprobar109/>}
 {info?.modo!=='local'&&<details className="box diag82"><summary>Estado de los servicios</summary>
 {info?Object.entries({sql:'Inventario · Turso',files:'Adjuntos · Blob privado',users:'Acceso individual',images:'Imágenes · Serper',rc112:'Base relacional y copia de seguridad'}).map(([k,t])=><div key={k} className="v6line"><b>{t}</b><span>{info[k]?(k==='sql'||k==='files'?'Conectado':'Configurado'):'Pendiente'}</span></div>):'Consultando…'}</details>}
 {info?.modo==='local'?null:team?<div className="box"><h2>{session.id} · {session.area||session.role}</h2>
 <p>Los cambios se envían automáticamente. La pestaña activa busca cambios cada 12 segundos y al volver a ella.</p>
 <div className="v6actions"><button className="sub" onClick={refresh}>Recuperar versión del equipo</button><button className="sub" onClick={()=>{
 const url=URL.createObjectURL(new Blob([storage.getItem(key)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='respaldo-v112.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
 }}>Descargar copia sin adjuntos</button><button className="sub" onClick={exit}>Cerrar sesión</button></div></div>:
 info?.users&&info?.sql?<form className="box vform" onSubmit={enter}><h2>Inventario compartido</h2><label>Clave privada de pruebas<input name="key" type="password" autoComplete="current-password" autoCapitalize="none" spellCheck={false} aria-describedby="key-help" required/></label><p id="key-help">Pega la clave privada que guardaste al crear tu acceso. La huella SHA-256 solo sirve para la activación.</p><button disabled={loading} className="action">Entrar al inventario compartido</button></form>:<p className="box">El acceso compartido requiere una base de prueba y usuarios configurados. Puedes seguir trabajando en este navegador.</p>}
 {!team&&info?.modo!=='local'&&<PersonalKey/>}
 <p role="alert">{msg}</p><Link to="/almacen">← Volver al catálogo</Link></section>
}

