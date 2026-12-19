import {review,Review82} from './Review82'
import {SearchImage} from './SearchImage'
import {team,storage,write} from './session81'
import {useState,useEffect} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {api,db,key,totals,demo} from './api'
import {urlArchivo,subirArchivo} from './subida'
import {rol} from './sesion'
import {puede} from '../../src/domain/permisos'
import {move,undo,decide} from './inventory'
import {normalizarTexto as norm} from '../../src/domain/texto'
const edit=puede(rol,'stock.editar'),fmt=s=>new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
const pending=b=>b.undone?[]:b.filas.filter(f=>f.status==='Pendiente')
const pics=m=>m.archivoId||m.imagenUrl
const state=m=>m.photo?.state||(pics(m)?'Referencial':'Sin imagen')
import {Operations} from './Operations'

import {Pieces} from './Pieces'
function save(fn,msg){
 if(!edit)return
 try{const d=db();fn(d);write(JSON.stringify(d));window.dispatchEvent(new CustomEvent('saved',{detail:msg}));return true}catch(e){alert(e.message);return false}
}
export function Shelf({children}){
 const [more,show]=useState(false)
 const path=useLocation().pathname.split('/')[2]||'',d=db();totals(d)
 if(rol==='ventas')return <p>Sin acceso a Almacén</p>
 const rows=d.orders.filter(p=>!p.cancelado).flatMap(p=>p.lineas.filter(l=>l.comprado>l.recibido+1e-9).map(l=>({...l,p})))
 const n=review(d).total
 const tabs=[['','Inventario'],['reposicion','Reposición'],['herramientas','Herramientas'],['escanear','Escanear'],['importaciones','Excel'+(n?' · '+n:'')],['retazos','Piezas y retazos'],['recepciones','Recepciones'+(rows.length?' · '+rows.length:'')],['movimientos','Movimientos'],['identificacion','Fotos']]
 const link=([v,t])=><Link key={v} className={v===path?'active':''} to={'/almacen'+(v?'/'+v:'')}>{t}</Link>
 return <><nav className="nav7">{[tabs[0],tabs[4],tabs[2],tabs[1]].map(link)}<button aria-expanded={more} onClick={()=>show(!more)}>{[tabs[3],...tabs.slice(5)].find(x=>x[0]===path)?.[1]||'Más'} {more?'−':'+'}</button></nav>
 {more&&<nav className="more7">{[tabs[3],...tabs.slice(5)].map(link)}</nav>}
 {['reposicion','herramientas','escanear'].includes(path)?<Operations path={path} d={d}/>:path==='retazos'?<Pieces d={d} save={save} edit={edit}/>:path==='importaciones'?<Imports d={d}/>:path==='movimientos'?<Moves d={d}/>:path==='identificacion'?<Identify d={d}/>:path==='recepciones'?<><h1>Recepciones</h1><p className="desc">Abre el pedido para confirmar la cantidad recibida o anular una recepción.</p>{rows.map(l=><div className="box" key={l.id}><div className="spread"><div><b>{l.material} {l.color}</b><p>{l.p.proyecto||'Reposición'} · {l.recibido} de {l.comprado} recibidas</p></div><Link className="action" to={'/pedidos/'+l.p.id}>Pendiente · {+(l.comprado-l.recibido).toFixed(4)} {l.unidad} →</Link></div></div>)}{!rows.length&&'Todo recibido.'}<Link to="/pedidos">Ver todos los pedidos →</Link></>:children}</>
}
function Imports({d}){
 const [busy,setBusy]=useState(false),[err,setErr]=useState(''),[sel,select]=useState(''),list=d.imports||[],b=list.find(x=>x.id===sel)||list[0]
 const [adding,add]=useState(!b),[downloading,download]=useState(false)
 async function original(){
  download(true)
  try{const a=document.createElement('a');a.href=await urlArchivo(b.fileId);a.download=b.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
  catch{setErr('No se pudo descargar el archivo original. Comprueba tu conexión.')}finally{download(false)}
 }
 async function load(file){
 if(busy||!file||!team)return
 if(file.name&&!/\.xlsx$/i.test(file.name)){setErr('Selecciona un archivo .xlsx de Almacén.');return}
 setBusy(true);setErr('')
 try{select('');const body=await file.arrayBuffer();await api('/api/stock/excel?aplicar=1',{method:'POST',body,name:file.name||'Ejemplo de Almacén.xlsx'});select('');add(false)}catch(e){setErr(e.message)}finally{setBusy(false)}
 }
 const count=k=>b.filas.filter(f=>f.status===k).length
 const old=b?.filas.filter(f=>f.fecha&&Date.parse(b.at)-Date.parse(f.fecha)>90*86400000).length
 const undated=b?.filas.filter(f=>!f.fecha).length
 return <div className="imports82">
 <div className="heading82"><div><h1>Importaciones</h1><p>{team?'Inventario compartido · Almacén':'Inicia sesión para guardar en el inventario del equipo.'}</p></div>
 {edit&&team&&b&&<button className="action" aria-expanded={adding} onClick={()=>add(!adding)} disabled={busy}>{adding?'Cerrar carga':'+ Importar Excel'}</button>}</div>
 {!team&&<div className="gate82"><div><b>La carga de Excel requiere una sesión de equipo</b><p>Tu copia local permanecerá separada. Si el equipo ya tiene el archivo, consulta el historial antes de volver a cargarlo.</p></div><Link className="action" onClick={()=>sessionStorage.setItem('eo:return82','excel')} to="/equipo">Entrar al equipo →</Link></div>}
 {team&&edit&&adding&&<div className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void load(e.dataTransfer.files[0])}}><strong>{busy?'Procesando el archivo…':'Arrastra el Excel de Almacén aquí'}</strong><p>Al seleccionarlo se actualizarán los saldos del equipo de prueba. Las diferencias se separan para revisión.</p><label className="action">Seleccionar Excel<input disabled={busy} type="file" className="sr-only" accept=".xlsx" onChange={e=>{void load(e.target.files[0]);e.target.value=''}}/></label><small>.xlsx · Hasta 4 MB</small></div>}
 {err&&<p role="alert" className="warn">{err}</p>}
 {b?<><div className="history82"><h2>Historial ({list.length})</h2><select className="pick" aria-label="Carga" value={b.id} onChange={e=>select(e.target.value)}>{list.map(x=><option value={x.id} key={x.id}>{x.name} · {fmt(x.at)}{x.undone?' · Revertida':''}</option>)}</select></div>
 <section className="receipt82">
 <div className="heading82"><div><h2>{b.name}</h2><p>{fmt(b.at)} · {b.by} · {b.undone?'Revertida':team?'Procesada':'Copia local'}</p></div>{b.fileId&&<button className="sub" disabled={downloading} onClick={original}>Descargar original ↓</button>}</div>
 <div className="metrics82">{[['Filas leídas',b.filas.length],['Nuevas',count('Creado')],['Actualizadas',count('Actualizado')],['Sin cambio',count('Sin cambio')],['Herramientas',b.gear?.read||0],['Fotos del Excel',b.images||0]].map(([label,n])=><div key={label}><span>{label}</span><b>{n}</b></div>)}</div>
 {!!(old||undated)&&<p className="dates82">Fechas del archivo · {old||0} filas con más de 90 días al importar · {undated||0} sin fecha de conteo</p>}
 <details><summary>Informe de la carga · {b.avisos.length} avisos</summary>
 {b.gear&&<p>Herramientas · {b.gear.changed} cambios y {b.gear.review} observaciones al importar.</p>}
 {!!b.hojasOmitidas.length&&<p>Hojas omitidas · {b.hojasOmitidas.join(', ')}</p>}{b.avisos.map((x,i)=><p key={i}>{x}</p>)}</details></section>
 {team&&<Review82 d={d} select={select} edit={edit&&team} save={save}/>}
 <div className="box" id="balances82"><h2>Detalle de la carga seleccionada</h2>
 {pending(b).map(f=><div className="warn" key={b.filas.indexOf(f)}><b>{f.material} {f.color} · {f.reason}</b><p>{f.hoja} · fila {f.fila} · {f.fecha||'Sin fecha'}</p><p>Antes {f.antes??'—'} · Excel {f.cantidad} · Movimientos posteriores {f.delta}</p>
 {f.piezas&&<p>{f.detalle} · {f.problem?"Revisa el Excel.":"Confirmar reemplaza el desglose actual."}</p>}{edit&&team&&<div className="spread mt-3"><button className="sub" onClick={()=>save(d=>{let x=d.imports.find(x=>x.id==b.id);decide(d,x,x.filas[b.filas.indexOf(f)],null)},'Stock conservado')}>Conservar stock</button>
 {!f.problem&&f.materialId?<form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();const value=Number(e.currentTarget.qty.value);save(d=>{let x=d.imports.find(x=>x.id==b.id);decide(d,x,x.filas[b.filas.indexOf(f)],value)},'Stock conciliado')}}><label>Saldo final <input className="pick w-24" aria-label="Saldo final" name="qty" type="number" min="0" step="any" required defaultValue={f.proposed}/></label><button className="action">Confirmar saldo</button></form>:<span>Corrige la fila en el Excel.</span>}</div>}</div>)}
 <details><summary>Detalle de {b.filas.length} filas</summary>{b.filas.map((f,i)=><div className="ledger" key={i}><span>{f.materialId?<Link to={"/almacen/"+f.materialId}>{f.material}</Link>:f.material} {f.color}<small>{f.hoja} · fila {f.fila} · {f.fecha||'Sin fecha'} · Excel {f.cantidad}</small></span><b>{f.antes??'—'} → {f.move?f.resolved??f.proposed:f.antes??'—'} {f.unidad}</b><span>{f.status}</span></div>)}</details>
 {edit&&team&&!b.undone&&<button className="sub self-start" onClick={()=>{if(confirm('Se restaurarán los saldos anteriores. Las fichas nuevas se conservan.'))save(d=>undo(d,d.imports.find(x=>x.id==b.id)),'Carga revertida')}}>Revertir saldos de esta carga</button>}
 </div></>:<p className="box">{team?"El equipo aún no tiene importaciones.":"No hay importaciones locales."}</p>}</div>
}
function Moves({d}){
 const [q,set]=useState(''),[id,pick]=useState(d.mats[0].id),m=d.mats.find(x=>x.id===id)
 return <><h1>Movimientos</h1><p className="desc">Entradas, conteos, salidas y devoluciones registrados desde esta versión. Horario de Lima.</p>
 {edit&&<details className="box"><summary>＋ Registrar salida o devolución</summary>
 <form className="flow mt-4" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,t=form.kind.value,idx=Number(form.variant.value),n=Number(form.qty.value),note=form.note.value.trim();if(save(d=>{const v=d.mats.find(x=>x.id===id),s=v.stock[idx];if(!s||!note||n<=0)throw Error('Revisa el material, la cantidad y el destino.');move(d,v,s.color,s.cantidad+(t==='Salida'?-n:n),t,note)},'Movimiento registrado'))form.qty.value=''}}>
 <label>Operación<select name="kind"><option>Salida</option><option>Devolución</option></select></label>
 <label>Material<select value={id} onChange={e=>pick(e.target.value)}>{d.mats.filter(x=>!(['tubo','perfil'].includes(x.tipo)&&x.unidadCompra==='m')).map(x=><option value={x.id} key={x.id}>{x.nombre}</option>)}</select></label>
 <label>Color y saldo<select key={id} name="variant">{m.stock.map((s,i)=><option key={i} value={i}>{s.color||'Sin color'} · {s.cantidad} {m.unidadCompra}</option>)}</select></label>
 <label>Cantidad<input required type="number" min="0" step="any" name="qty"/></label><label>OP o motivo<input name="note" required placeholder="OP-248 · Armado"/></label><button className="action" disabled={!m.stock.length}>Guardar movimiento</button></form></details>}
 <div className="box"><input className="pick" type="search" placeholder="Buscar material, movimiento u OP" onChange={e=>set(e.target.value)}/>{(d.moves||[]).filter(x=>norm([x.name,x.note,x.kind,x.color].join(' ')).includes(norm(q))).map(x=><div className="ledger" key={x.id}><span><b>{x.name} {x.color}</b><small>{fmt(x.at)} · {x.by}</small></span><span>{x.kind}<small>{x.note}</small></span><b>{x.before??'—'} → {x.after??'—'}</b></div>)}{!d.moves?.length&&'Aún no hay movimientos.'}</div></>
}
export function Reference({id}){
 const m=db().mats.find(x=>x.id===id),[src,set]=useState(m?.imagenUrl)
 useEffect(()=>{set(m?.imagenUrl);if(m?.archivoId)urlArchivo(m.archivoId).then(set).catch(()=>set(null))},[m?.archivoId,m?.imagenUrl])
 return src?<div className="flex items-center gap-3"><a target="_blank" rel="noopener" href={src}><img className="ref" src={src} alt={m.nombre}/></a><div><strong>{state(m)}</strong><small>{m.photo?.page?.startsWith('https://')?<a href={m.photo.page} target="_blank" rel="noopener noreferrer">{m.photo.source} ↗</a>:m.photo?.source||'Catálogo de muestra'}</small></div></div>:<small>Sin imagen</small>
}
export function Photo({id,done}){
 const m=db().mats.find(x=>x.id===id),[term,set]=useState(m.nombre),[blob,file]=useState(null),[source,src]=useState(''),[own,flag]=useState(false),[err,error]=useState(''),[preview,url]=useState('')
 useEffect(()=>{if(!blob){url('');return}const a=URL.createObjectURL(blob);url(a);return()=>URL.revokeObjectURL(a)},[blob])
 async function commit(){
 try{if(!blob||!['image/png','image/jpeg','image/webp'].includes(blob.type)||blob.size>25*1024**2)throw Error('Elige una imagen JPG, PNG o WebP de hasta 25 MB.')
 if(!own&&!source.trim())throw Error('Indica el proveedor o enlace de origen.')
 const test=new Image();test.src=preview;await test.decode()
 await api('/api/materiales/'+id+'/imagen',{method:'PUT',body:JSON.stringify({archivoId:await subirArchivo(blob),source:source.trim()||'Cámara de Almacén',state:own?'Fotografía propia':'Referencial'})});done()
 }catch(e){error(e.message)}}
 return <div className="photo" key={id} onPaste={e=>{if(e.clipboardData.files[0])file(e.clipboardData.files[0])}}>
 <Reference id={id}/>{edit&&<><SearchImage key={id} term={term} replace={!!pics(m)} select={async i=>{
 const current=db().mats.find(x=>x.id===id)
 if(!current||current.archivoId!==m.archivoId||current.imagenUrl!==m.imagenUrl)throw Error('La imagen cambió. Reabre la ficha para revisarla.')
 await api('/api/materiales/'+id+'/imagen',{method:'PUT',body:JSON.stringify({archivoId:i.archivoId,source:i.source,page:i.page,provider:'Serper',state:'Referencial'})})
 done()
 }}/><p>Puedes subir una imagen autorizada, pegarla aquí o tomar una foto.</p>
 <div className="flex flex-wrap gap-2"><label className="sub">Elegir imagen<input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{file(e.target.files[0]);flag(false)}}/></label><label className="sub">Tomar foto<input className="sr-only" type="file" accept="image/*" capture="environment" onChange={e=>{file(e.target.files[0]);flag(true)}}/></label></div>
 {blob&&<><img src={preview} alt="Vista previa" className="max-h-44 object-contain"/><label><input type="checkbox" checked={own} onChange={e=>flag(e.target.checked)}/> Fotografía propia</label><input placeholder="Fuente, proveedor o enlace" className="pick" value={source} onChange={e=>src(e.target.value)}/><button className="action" onClick={commit}>Guardar y continuar</button></>}
 {err&&<p role="alert">{err}</p>}
 {pics(m)&&<div className="flex gap-2 flex-wrap">{state(m)==='Referencial'&&<button className="action" onClick={()=>{if(confirm('¿Confirmas que la imagen corresponde a este material?')&&save(d=>{const v=d.mats.find(x=>x.id==id);v.photo={...v.photo,source:v.photo?.source||'Catálogo de muestra',state:'Verificada',by:rol,at:new Date().toISOString()}},'Referencia verificada'))done()}}>Verificar imagen</button>}<button className="sub" onClick={()=>{if(confirm('¿Quitar la imagen?')&&save(d=>{let v=d.mats.find(x=>x.id==id);v.archivoId=v.imagenUrl=v.photo=null},'Imagen retirada'))done()}}>Quitar imagen</button></div>}</>}</div>
}
function Identify({d}){
 const [idx,select]=useState(0),[f,filter]=useState('Sin imagen'),[q,search]=useState('')
 const list=d.mats.filter(m=>(f==='Todas'||f===state(m))&&norm(m.nombre).includes(norm(q))),i=Math.min(idx,list.length-1),v=list[i]
 return <><h1>Identificación</h1><p className="desc">Biblioteca compartida con Compras. Revisa las medidas y el modelo antes de verificar una imagen.</p>
 <div className="box"><div className="spread"><input className="pick grow" type="search" placeholder="Buscar material" onChange={e=>{select(0);search(e.target.value)}}/><select aria-label="Estado de foto" className="pick" onChange={e=>{select(0);filter(e.target.value)}}>{['Sin imagen','Referencial','Verificada','Fotografía propia','Todas'].map(s=><option key={s}>{s}</option>)}</select></div>
 {v?<><div className="spread"><button className="sub" disabled={!i} onClick={()=>select(i-1)}>← Anterior</button><b>{i+1} de {list.length}</b><button className="sub" disabled={i===list.length-1} onClick={()=>select(i+1)}>Siguiente →</button></div><h2>{v.nombre}</h2><p>{v.tipo} · {v.unidadCompra} · {v.ubicacion||'Sin ubicación'}</p><Photo id={v.id} key={v.id+state(v)} done={()=>select(f==='Todas'?(i+1)%list.length:i)}/></>:'Sin materiales en este filtro.'}</div></>
}
