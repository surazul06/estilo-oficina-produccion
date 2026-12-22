import {useState,useEffect,useRef} from 'react'
import {Link} from 'react-router-dom'
import {request,session,team} from './session81'
import {assignPhotos,identity,photoState} from './quality83'
import {lookup,errors} from './SearchImage'
const cap=10
export function Batch83({d,save,edit,Pic,Photo}){
 const [scope,setScope]=useState('Sin imagen'),[q,query]=useState(''),[ids,select]=useState([]),[selected,choose]=useState(null)
 const [results,setResults]=useState({}),[choices,pick]=useState({}),[busy,work]=useState(''),[msg,say]=useState('')
 const cancel=useRef(false),dialog=useRef(null)
 useEffect(()=>()=>{cancel.current=true},[])
 const state=m=>photoState(m),matches=m=>!q||identity(m.nombre+' '+m.tipo+' '+(m.ubicacion||'')).includes(identity(q))
 const all=d.mats, list=all.filter(m=>(scope==='Todas'||state(m)===scope)&&matches(m))
 const chosen=all.find(m=>m.id===selected)
 useEffect(()=>{if(chosen)dialog.current.showModal();else dialog.current.close()},[selected])
 const missing=all.filter(m=>state(m)==='Sin imagen').length
 const checked=list.filter(m=>ids.includes(m.id)),approved=checked.filter(m=>choices[m.id])
 const can=team&&edit, batch=can&&['Sin imagen','Referencial'].includes(scope)
 const change=()=>{select([]);say('')}
 const toggle=id=>select(ids.includes(id)?ids.filter(x=>x!==id):[...ids,id])
 async function search(){
  const targets=checked.filter(m=>!choices[m.id]&&!results[m.id]?.length)
  if(!targets.length||busy||!confirm('¿Enviar estos nombres a Serper?\n'+targets.map(m=>'• '+m.nombre.trim().slice(0,150)).join('\n')+'\nHasta '+targets.length+' búsquedas con cargo a tus créditos. Podrás elegir las fotos antes de guardar.'))return
  cancel.current=false;work('search');let count=0
  try{
   const health=await request('status')
   if(!health.images||!health.files)throw Error('Comprueba la configuración del equipo.')
   for(const m of targets){
    if(cancel.current)break
    say('Buscando '+(count+1)+' de '+targets.length+' · '+m.nombre)
    const items=await lookup(m.nombre.trim().slice(0,150))
    setResults(old=>({...old,[m.id]:items}));count++
   }
   say((cancel.current?'Búsqueda detenida. ':'')+count+' fichas consultadas. Elige las imágenes que correspondan.')
  }catch(e){say(e.message+' Se conservaron las sugerencias recibidas.')}finally{work('')}
 }
 async function apply(){
  const verify=scope==='Referencial',targets=verify?checked:approved
  if(busy||!targets.length||!confirm(verify?'¿Confirmas que las '+targets.length+' imágenes coinciden con sus materiales y medidas?':'¿Guardar '+targets.length+' referencias en el equipo? Verifica el permiso de uso. Quedarán pendientes de verificación.'))return
  work('save');cancel.current=false
  try{
   const uploads=new Map(),changes=[]
   for(const before of targets){
    if(cancel.current)return
    let image=choices[before.id]
    if(!verify&&!image.archivoId){
     say('Preparando '+(changes.length+1)+' de '+targets.length+' · '+before.nombre)
     if(!uploads.has(image.url)){
      const r=await request('images',{action:'save',url:image.url})
      if(!r.archivoId)throw Error(errors[r.error]||errors.save)
      uploads.set(image.url,r.archivoId)
     }
     image={...image,archivoId:uploads.get(image.url),provider:'Serper'}
     pick(old=>({...old,[before.id]:image}))
    }
    changes.push({before,image:verify?null:image})
   }
   if(!cancel.current&&save(z=>assignPhotos(z,changes,session.id),'Revisa el estado de sincronización')){
    select([]);pick({});say(targets.length+(verify?' fotos verificadas.':' referencias vinculadas. Revisa la pestaña Referencial.'))
   }
  }catch(e){say(e.message+' No se cambió ninguna ficha. Reintenta o desmarca el material.')}finally{work('')}
 }
 return <section className="photos83" data-draft={!!busy||ids.length>0}><div className="heading82"><div><h1>Fotos del catálogo</h1><p>Almacén y Compras · {all.length-missing} de {all.length} fichas con imagen</p></div><Link className="sub" to="/almacen">Volver al inventario</Link></div>
 <progress max={all.length||1} value={all.length-missing} aria-label="Fichas con foto"/>
 <div className="filters82">{['Sin imagen','Referencial','Verificada','Fotografía propia','Todas'].map(s=><button key={s} disabled={!!busy} aria-pressed={scope===s} onClick={()=>{setScope(s);change()}}>{s} · {all.filter(m=>s==='Todas'||s===state(m)).length}</button>)}</div>
 <input type="search" className="pick" aria-label="Filtrar fotos" placeholder="Buscar material, familia o ubicación" disabled={!!busy} value={q} onChange={e=>{query(e.target.value);change()}}/>
 {!team&&<Link className="sub" to="/equipo">Entrar al equipo para buscar por lotes →</Link>}
 {batch&&!!list.length&&<div className="dock83">
 <button className="sub" disabled={!!busy} onClick={()=>select(ids.length?[]:list.slice(0,cap).map(x=>x.id))}>{ids.length?'Limpiar · '+ids.length:'Seleccionar '+Math.min(cap,list.length)}</button>
 {scope==='Sin imagen'?<><button className="action" disabled={!!busy||!checked.some(m=>!choices[m.id]&&!results[m.id]?.length)} onClick={search}>Buscar con Serper · {checked.filter(m=>!choices[m.id]&&!results[m.id]?.length).length}</button>
 {!!approved.length&&<button className="action" disabled={!!busy} onClick={apply}>Guardar referencias · {approved.length}</button>}</>:<button className="action" disabled={!!busy||!checked.length} onClick={apply}>Verificar fotos · {checked.length}</button>}
 {busy==='search'&&<button className="sub" onClick={()=>{cancel.current=true}}>Detener</button>}
 </div>}
 <p role="status">{msg||(batch?'Selecciona hasta 10 fichas. Pulsa el nombre para revisar una foto o subir la tuya.':'Abre un material para ver su imagen.')}</p>
 {!list.length&&<p className="box">Sin coincidencias en esta categoría.</p>}
 <div className="batchGrid83">{list.map(m=>{
 const active=ids.includes(m.id),items=results[m.id],choice=choices[m.id]
 const others=active&&scope==='Sin imagen'?all.filter(v=>v.archivoId&&v.tipo===m.tipo):[]
 return <article key={m.id} className={active?'on83':''}>
 <div className="item83">{batch&&<input type="checkbox" aria-label={'Seleccionar '+m.nombre} checked={active} disabled={!!busy||!active&&ids.length>=cap} onChange={()=>toggle(m.id)}/>}
 <button disabled={!!busy} onClick={()=>choose(m.id)}><Pic m={m}/><span><b>{m.nombre}</b><small>{m.tipo} · {m.unidadCompra} · {state(m)}</small></span></button></div>
 {active&&scope==='Sin imagen'&&<>
 {!!others.length&&<select className="pick" disabled={!!busy} aria-label="Reutilizar foto de la misma familia" value={choice?.from||''} onChange={e=>{const v=others.find(x=>x.id===e.target.value);pick({...choices,[m.id]:v?{...v.photo,archivoId:v.archivoId,source:v.photo?.source||'Catálogo',from:v.id}:null})}}><option value="">Reutilizar foto de la familia…</option>{others.map(x=><option key={x.id} value={x.id}>{x.nombre}</option>)}</select>}
 {items&&(!items.length?<small>Sin resultados. Abre la ficha para ajustar la búsqueda.</small>:<div className="tiles83">{items.map(i=><button key={i.url} disabled={!!busy} aria-pressed={i.url===choice?.url} onClick={()=>pick({...choices,[m.id]:i.url===choice?.url?null:i})}><img loading="lazy" referrerPolicy="no-referrer" alt={i.title} src={i.url} onError={e=>e.currentTarget.closest('button').disabled=true}/></button>)}</div>)}
 {choice&&<div className="chosen83">{choice.from?<Pic m={others.find(x=>x.id===choice.from)}/>:<img src={choice.url} alt={choice.title} referrerPolicy="no-referrer"/>}<b>{choice.from?'Foto reutilizada':choice.title}</b>{choice.page?.startsWith('https://')?<a target="_blank" rel="noreferrer" href={choice.page}>{choice.source} ↗</a>:choice.source}</div>}
 </>}</article>
 })}</div>
 <dialog ref={dialog} className="vdialog" onCancel={()=>choose(null)}><div className="vdetail"><button className="sub" onClick={()=>choose(null)}>Cerrar ×</button>{chosen&&<><h2>{chosen.nombre}</h2><Photo key={chosen.id} id={chosen.id} done={()=>{choose(null);change();pick({})}}/></>}</div></dialog>
 </section>
}
