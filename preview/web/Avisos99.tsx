import {useEffect,useState,useRef,useMemo} from 'react'
import {Link} from 'react-router-dom'
import {totals} from './api'
import {session,team,replica} from './session81'
import {pendientes99} from '../server/rc99.mjs'
import {inspect} from './overview90'
import {avisos98} from './gestion98'
const tipos=['Bloqueos','Retrasos','Faltantes','Revisar','En compra','Reposición']
const key='eo:99:'+JSON.stringify([team,session?.id,replica])
const cargar=()=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}}
async function notificar(texto){
 const opciones={body:texto,tag:'eo100'}
 if('serviceWorker' in navigator){
  try{
   const r=await navigator.serviceWorker.register('/avisos100/worker.js')
   if(r.active)return await r.showNotification('Estilo Oficina',opciones)
  }catch{}
 }
 new Notification('Estilo Oficina',opciones)
}
export function Avisos({data}){
 const ref=useRef(null),prev=useRef(null)
 const [config,C]=useState(()=>({tipos:tipos.slice(0,4),solo:false,browser:false,...cargar()}))
 const [leidos,L]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(key+':leidos'))||[]}catch{return []}})
 const [abierto,A]=useState(false)
 const [tick,T]=useState(0),[msg,M]=useState(''),[error,E]=useState('')
 useEffect(()=>{const t=setInterval(()=>{T(i=>i+1);if(document.hidden&&config.browser)window.dispatchEvent(new Event('retry82'))},30000);return()=>clearInterval(t)},[config.browser])
 useEffect(()=>{
  const abrir=e=>{if(e.origin===location.origin&&e.data==='eo100:alertas'&&!document.querySelector('dialog[open],[data-draft84=true],form:focus-within'))location.hash='/alertas'}
  navigator.serviceWorker?.addEventListener('message',abrir)
  return ()=>navigator.serviceWorker?.removeEventListener('message',abrir)
 },[])
 const base=useMemo(()=>{const d=structuredClone(data);totals(d);return {d,jobs:inspect(d).jobs}},[data])
 const xs=useMemo(()=>avisos98(base.d,base.jobs),[base,tick])
 const activos=pendientes99(xs,{tipos},[],session?.id)
 const nuevos=pendientes99(xs,config,leidos,session?.id)
 function marcar(ids){L(ids);try{sessionStorage.setItem(key+':leidos',JSON.stringify(ids))}catch{E('Lectura guardada solo en esta sesión.')}}
 function guardar(obj){const val={...config,...obj};C(val);try{localStorage.setItem(key,JSON.stringify(val))}catch{E('Preferencia válida solo en esta sesión.')}}
 useEffect(()=>{
  const vigentes=new Set(activos.map(x=>x.id)),keep=leidos.filter(id=>vigentes.has(id))
  if(keep.length!==leidos.length)marcar(keep)
  const añadidos=nuevos.filter(x=>!prev.current?.has(x.id))
  if(prev.current&&añadidos.length){
   const texto=añadidos.length+' avisos nuevos · '+añadidos[0].tipo
   M(texto)
   if(config.browser&&document.hidden&&'Notification' in window&&Notification.permission==='granted'){
    notificar(texto).catch(()=>E('Este dispositivo solo admite la bandeja interna.'))
   }
  }
  prev.current=vigentes
 },[data,tick])
 useEffect(()=>{if(!msg)return;const timer=setTimeout(()=>M(''),5000);return()=>clearTimeout(timer)},[msg])
 async function navegador(){
  if(config.browser)return guardar({browser:false})
  try{if('Notification' in window&&await Notification.requestPermission()==='granted'){E('');if('serviceWorker' in navigator)navigator.serviceWorker.register('/avisos100/worker.js').catch(()=>{});return guardar({browser:true})}}catch{}
  E('El navegador no concedió permiso. Los avisos internos siguen disponibles.')
 }
 return <><button className="campana99" aria-label={'Notificaciones · '+nuevos.length} onClick={()=>{A(true);ref.current.showModal()}}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 10a7 7 0 0114 0v4l2 3H3l2-3zM10 20q2 3 4 0"/></svg>{!!nuevos.length&&<b>{nuevos.length}</b>}</button>
 {msg&&<div className="aviso99" role="status">{msg}</div>}
 <dialog className="bandeja99" ref={ref} onClose={()=>A(false)} aria-label="Notificaciones">{abierto&&<><div className="spread90"><h2>Notificaciones</h2><button onClick={()=>ref.current.close()} aria-label="Cerrar notificaciones">✕</button></div>
 <details><summary>Preferencias de este dispositivo</summary>
 {tipos.map(t=><label key={t}><input type="checkbox" checked={config.tipos.includes(t)} onChange={e=>guardar({tipos:e.target.checked?[...config.tipos,t]:config.tipos.filter(x=>x!==t)})}/>{t}</label>)}
 {team&&<label><input type="checkbox" checked={config.solo} onChange={e=>guardar({solo:e.target.checked})}/>Solo asignadas a mí</label>}
 <button onClick={navegador}>{config.browser?'Desactivar':'Activar'} avisos del navegador</button><p>Funcionan con la plataforma abierta y la pestaña en segundo plano, según el navegador.</p></details>
 {error&&<p role="alert">{error}</p>}
 {nuevos.length?<button onClick={()=>marcar([...leidos,...nuevos.map(x=>x.id)])}>Marcar todas como leídas</button>:<p>Estás al día. No hay avisos nuevos.</p>}
 {nuevos.map(x=><Link key={x.id} onClick={()=>{marcar([...leidos,x.id]);ref.current.close()}} to={x.to}><small>{x.tipo} · {x.j?.o.code||'Almacén'}</small><b>{x.titulo}</b>{x.detalle}</Link>)}
 <Link to="/alertas" onClick={()=>ref.current.close()}>Abrir centro de alertas →</Link></>}</dialog></>
}
