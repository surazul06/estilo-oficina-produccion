import {Reader,Parts,Cutting,Costing} from './Engineering88'
import {useState} from 'react'
import {Link,useNavigate,useParams} from 'react-router-dom'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {db,api,totals} from './api'
import {rol} from './sesion'
import {Pic} from './Stockroom'
import {plan} from './plan'
import {coverage} from './coverage86'
import {current,expand} from '../server/bom87.mjs'
import {subirArchivo,urlArchivo} from './subida'
const edit=['almacen','admin'].includes(rol)
const path=p=>'/productos/'+p.id
const show=n=>n==null?'—':n.toLocaleString('es-PE',{maximumFractionDigits:4})
const amount=(n,u)=>show(n)+' '+(n===1||n==null?u:['unidad','par'].includes(u)?u+'es':['plancha','pieza','juego','barra','caja','bolsa','paquete','rollo','tubo'].includes(u)?u+'s':u)
const size=v=>[v.width,v.depth,v.height].every(Boolean)?[v.width,v.depth,v.height].join(' × ')+' mm':'Medidas pendientes'
const Back=()=> <Link className="hide87" to="/productos">← Productos</Link>
const status=(p,v)=>v===p.draft?'Borrador':v===current(p)?'Vigente':'Histórica'
const unit=l=>l.type==='tubo'&&l.unit==='m'||l.type==='perfil'&&l.unit==='m'?'cortes':l.unit
function Cover({v}){
 if(v.photo)return <div className="cover87"><Pic key={v.photo} m={{nombre:v.name,archivoId:v.photo}}/></div>
 if(!v.width||!v.height||!v.depth)return <div className="cover87">Sin foto ni medidas</div>
 const scale=Math.min(132/(v.width+v.depth*.55),98/(v.height+v.depth*.32))
 const w=v.width*scale,h=v.height*scale,x=v.depth*.55*scale,y=v.depth*.32*scale
 return <div className="cover87"><svg viewBox={[-4,-y-4,w+x+8,h+y+8].join(' ')} stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" aria-label={size(v)}>
 <path d={'M0 0h'+w+'v'+h+'H0Z'} fill="white"/>
 <path d={'M0 0l'+x+' '+(-y)+'h'+w+'l'+(-x)+' '+y+'Z'} fill="#dfece8"/>
 <path d={'M'+w+' 0l'+x+' '+(-y)+'v'+h+'l'+(-x)+' '+y+'Z'} fill="#c0d6d3"/>
 </svg><small>Volumen de referencia · Sin foto</small></div>
}
export function Catalog(){
 const d=db();totals(d)
 const {id,mode}=useParams(),go=useNavigate(),[error,E]=useState(''),[busy,B]=useState(false)
 const list=d.products87||[],p=list.find(x=>x.id===id)
 const v=p&&(mode==='borrador'?p.draft:mode==='editar'?p.draft||current(p):mode?p.versions.find(x=>x.rev===+mode):current(p)||p.draft)
 const fail=e=>{E(e.message);window.scrollTo(0,0)}
 async function send(action,input){
  if(busy)return
  B(true);E('')
  try{
   if(action==='save'){
    for(const key of ['pdf','photo']){
     const file=input[key]
     if(file instanceof File){
      if(!file.size||file.size>4000000||!(key==='pdf'?file.type==='application/pdf':['image/jpeg','image/png','image/webp'].includes(file.type)))throw Error('Revisa el tipo de archivo y el límite de 4 MB.')
      input[key]=await subirArchivo(file)
     }
    }
   }
   const result=await api('/api/productos'+(p?'/'+id+'/'+action:''),{method:'POST',body:JSON.stringify(input)})
   go(action==='orden'?'/produccion/'+result.id:path(result)+(action==='save'?'/borrador':''))
  }catch(e){fail(e)}finally{B(false)}
 }
 const ctx={d,p,v,go,busy,send,fail}
 return <main className="buy85 cat87">
 {error&&<div role="alert" className="error85">{error}</div>}
 {!id?<List list={list}/>:edit&&(id==='nuevo'||mode==='editar'&&v)?<Editor {...ctx}/>:v?<Sheet {...ctx}/>:<Back/>}
 </main>
}
function List({list}){
 const [q,Q]=useState(''),[filter,F]=useState('Todos')
 const filters={'Todos':()=>true,'Vigentes':p=>current(p),'Con borrador':p=>p.draft}
 const rows=list.filter(filters[filter]).filter(p=>[p.draft,current(p)].some(v=>v&&norm([p.sku,v.name,v.family,v.finish,...v.lines.map(l=>l.label)].join(' ')).includes(norm(q))))
 return <><div className="head85"><div><h1>Productos</h1><p>Modelos, fichas técnicas y listas de materiales</p></div>{edit&&<Link className="primary85" to="/productos/nuevo">＋ Nuevo producto</Link>}</div>
 <div className="strip85"><input type="search" placeholder="Buscar código, modelo, familia o material" value={q} onChange={e=>Q(e.target.value)}/><div className="tabs86">{Object.entries(filters).map(([f,test])=><button key={f} aria-pressed={filter===f} onClick={()=>F(f)}>{f} · {list.filter(test).length}</button>)}</div></div>
 {!list.length?<section className="intro87"><span>01 / CATÁLOGO</span><h2>Del modelo a la orden de producción</h2><p>Registra las medidas, el acabado y los consumos de un lote base. Con una ficha publicada podrás calcular materiales para cualquier cantidad y revisar el stock antes de crear la orden.</p>{edit&&<Link to="/productos/nuevo">Crear la primera ficha →</Link>}</section>:!rows.length?<p>Sin resultados para esta búsqueda.</p>:null}
 <div className="cards87">{rows.map(p=>{
 const v=filter==='Con borrador'?p.draft:current(p)||p.draft
 return <Link className="box85" to={path(p)+(v===p.draft?'/borrador':'')} key={p.id}><Cover v={v}/><div className="between85"><small>{p.sku} · Rev. {v.rev}</small><b className="pill86">{status(p,v)}</b></div><h2>{v.name}</h2><p>{v.family} · {size(v)}</p><div className="between85"><b>{v.lines.length} materiales</b>{p.draft&&v!==p.draft?'Borrador pendiente →':'Ver ficha →'}</div></Link>
 })}</div></>
}
function Editor({d,p,v,send,busy}){
 const [fileKey,reset]=useState(0)
 const [lines,L]=useState(v?.lines||[]),[q,Q]=useState(''),[removed,R]=useState({})
 const options=d.mats.flatMap(m=>m.stock.map(s=>({m,color:s.color}))).filter(({m,color})=>norm([m.nombre,m.tipo,color].join(' ')).includes(norm(q))&&!lines.some(l=>l.mid===m.id&&norm(l.color||'')===norm(color||'')))
 function submit(e){
  e.preventDefault()
  const f=Object.fromEntries(new FormData(e.currentTarget))
  for(const key of ['width','depth','height','base'])f[key]=+f[key]
  for(const key of ['photo','pdf'])if(!f[key].size)f[key]=removed[key]?'':v?.[key]||''
  f.lines=lines.map((l,i)=>({...l,qty:+f['qty'+i],waste:+f['waste'+i],kerf:+f['kerf'+i]||0,length:+f['length'+i]||0,width:+f['width'+i]||0,note:f['note'+i]}))
  send('save',{...f,token:v?.token})
 }
 return <><Back/><form onSubmit={submit}>
 <div className="head85"><h1>{p?'Editar borrador · '+p.sku:'Nuevo producto'}</h1><button disabled={busy} className="primary85">Guardar borrador</button></div>
 <section className="box85"><h2>Ficha técnica</h2><div className="fields85">
 <label>Código de producto<input name="sku" readOnly={!!p} required maxLength={45} defaultValue={p?.sku} placeholder="Ej. ESC-01"/></label>
 <label>Modelo<input required name="name" maxLength={100} defaultValue={v?.name} placeholder="Ej. Escritorio lineal"/></label>
 <label>Familia<input name="family" maxLength={70} defaultValue={v?.family} placeholder="Ej. Escritorios"/></label>
 <label>Acabado<input name="finish" maxLength={130} defaultValue={v?.finish}/></label></div>
 <div className="fields85">{[['width','Ancho'],['depth','Fondo'],['height','Alto']].map(([k,t])=><label key={k}>{t} (mm)<input type="number" name={k} min="1" defaultValue={v?.[k]||''}/></label>)}</div>
 <label>Especificaciones y montaje<textarea name="notes" maxLength={2500} rows={3} defaultValue={v?.notes}/></label>
 <div className="fields85">{['photo','pdf'].map(k=><label key={k}>{k==='pdf'?'Plano o ficha PDF':'Foto del producto'} · hasta 4 MB<input name={k} type="file" onChange={()=>{if(k==='pdf')reset(x=>x+1)}} accept={k==='pdf'?'application/pdf':'image/jpeg,image/png,image/webp'}/>{v?.[k]&&<span><input type="checkbox" onChange={e=>{R({...removed,[k]:e.target.checked});if(k==='pdf')reset(x=>x+1)}}/> Retirar adjunto actual</span>}</label>)}</div>
 <Reader key={fileKey} pdf={!removed.pdf&&v?.pdf} options={options} add={l=>L([...lines,l])}/></section>
 <div className="grid85 edit87"><section className="box85"><h2>Lista de materiales · BOM</h2>
 <label>Productos del lote base<input type="number" min="1" required name="base" defaultValue={v?.base||1}/></label>
 <p>Indica el consumo total de ese lote. Si una plancha rinde cuatro muebles, registra 4 productos y 1 plancha. Ajusta también los demás consumos al mismo lote.</p>
 {lines.map((l,i)=><article key={JSON.stringify([l.mid,l.color])}><div className="between85"><h3>{l.label} {l.color}</h3><button type="button" className="danger85" onClick={()=>L(lines.filter(x=>x!==l))}>Quitar</button></div>
 <div className="fields85"><label>Consumo · {unit(l)}<input type="number" name={'qty'+i} min="0.0001" step="any" required defaultValue={l.qty}/></label>
 <label>Merma adicional (%)<input type="number" name={'waste'+i} min="0" max="100" step="0.01" required defaultValue={l.waste??0}/></label>
 {unit(l)==='cortes'&&<><label>Largo por corte (mm)<input type="number" min="1" name={'length'+i} required defaultValue={l.length}/></label><label>Disco (mm)<input type="number" min="0" max="50" name={'kerf'+i} required defaultValue={l.kerf??3}/></label></>}
 {l.type==='melamina'&&['length','width'].map(k=><label key={k}>Retazo opcional · {k==='length'?'largo':'ancho'} (mm)<input type="number" min="1" name={k+i} defaultValue={l[k]||''}/></label>)}
 <label>Uso en el producto<input name={'note'+i} maxLength={140} defaultValue={l.note} placeholder="Ej. Puertas"/></label></div>
 {l.type==='melamina'&&l.unit==='plancha'&&<Parts panel={l.panel} onChange={panel=>L(lines.map(x=>x===l?{...x,panel}:x))}/>}</article>)}
 <button className="primary85" disabled={busy}>Guardar ficha y materiales</button></section>
 <aside className="box85"><h2>Agregar de Almacén</h2>
 <input type="search" value={q} onChange={e=>Q(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}} placeholder="Buscar material o color"/>
 {options.slice(0,8).map(({m,color})=><button className="need85" key={JSON.stringify([m.id,color])} type="button" onClick={()=>{L([...lines,{mid:m.id,label:m.nombre,unit:m.unidadCompra,type:m.tipo,color,qty:1}]);Q('')}}><Pic m={m}/><span>{m.nombre} {color}<small>Libre · {show(plan(d,m,color).available)} {m.unidadCompra}</small></span>＋</button>)}
 {!options.length&&<p>Sin más coincidencias. Revisa el conteo y el color en Almacén.</p>}</aside></div></form></>
}
function Sheet({d,p,v,go,send,busy,fail}){
 const [tab,T]=useState('Materiales')
 const [n,N]=useState(v.base),draft=v===p.draft,live=v===current(p)
 const ops=(d.production86||[]).filter(o=>o.bom87?.productId===p.id&&o.bom87.rev===v.rev)
 let sim,error
 try{sim=coverage(d,{lines:expand(d,v,n)},true)}catch(e){error=e.message}
 async function download(){
  try{const a=document.createElement('a');a.href=await urlArchivo(v.pdf);a.download=p.sku+'-Rev'+v.rev+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}catch(e){fail(e)}
 }
 return <><Back/><div className="head85"><div><small>{p.sku} · Rev. {v.rev} · {status(p,v)}</small><h1>{v.name}</h1></div>
 <div className="strip85 hide87"><select aria-label="Revisión" value={draft?'borrador':v.rev} onChange={e=>go(path(p)+'/'+e.target.value)}>{p.draft&&<option value="borrador">Borrador · {p.draft.rev}</option>}{[...p.versions].reverse().map(x=><option key={x.rev} value={x.rev}>Rev. {x.rev} · {status(p,x)}</option>)}</select>
 <button className="soft85" onClick={()=>window.print()}>Imprimir ficha</button>
 {edit&&(live||draft)&&<Link className="soft85" to={path(p)+(draft||!p.draft?'/editar':'/borrador')}>{draft?'Editar borrador':p.draft?'Ver borrador':'Nueva revisión'}</Link>}
 {draft&&rol==='admin'&&<button disabled={busy} className="primary85" onClick={()=>{if(confirm('¿Publicar esta ficha para las nuevas órdenes de producción? La revisión quedará fija.'))send('publish',{token:v.token})}}>Publicar revisión</button>}</div></div>
 <section className="box85 spec87"><Cover v={v}/><div><h2>{v.family||'Familia pendiente'}</h2><p>Ancho × fondo × alto</p><b>{size(v)}</b><p>Acabado · {v.finish||'Sin especificar'}</p><div style={{whiteSpace:'pre-wrap'}}>{v.notes}</div>
 <small>{draft?'Preparó '+v.by:'Publicó '+v.approvedBy} · {new Date(v.published||v.at).toLocaleDateString('es-PE',{timeZone:'America/Lima'})}</small>
 {v.pdf&&<button className="soft85 hide87" onClick={download}>Descargar PDF adjunto ↓</button>}</div></section>
 <div className="nav88 hide87">{['Materiales','Despiece',...(rol==='admin'?['Costeo']:[])].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>T(t)}>{t}</button>)}
 {tab!=='Materiales'&&<label>Unidades del lote<input type="number" min="1" value={n||''} onChange={e=>N(+e.target.value)}/></label>}</div>
 {tab!=='Materiales'&&error&&<p className="error85">{error}</p>}
 {tab==='Despiece'&&sim&&<><Cutting v={v} n={n} rows={sim.rows}/>{!sim.rows.some((r,i)=>r.l.length||v.lines[i].panel)&&<p>Agrega cortes de tubos o perfiles, o un despiece de melamina al editar la ficha.</p>}</>}
 <div hidden={tab!=='Costeo'}><Costing {...{d,p,v,n,rows:sim?.rows}}/></div>
 <div className={'grid85 '+(tab==='Materiales'?'':'off88')}><section className="box85"><h2>Lista de materiales · {v.lines.length}</h2><p>Base de {v.base} {v.base===1?'producto':'productos'} · Consumos antes de merma</p>
 {!v.lines.length&&<p>Agrega materiales para publicar la ficha.</p>}
 {v.lines.map((l,i)=>{
 const r=sim?.rows[i],m=d.mats.find(m=>m.id===l.mid)
 return <article key={i}><Link className="need85" to={'/almacen/'+l.mid}>{m&&<Pic m={m}/>}<span>{l.label} {l.color}<small>{l.note} {l.length>0&&(l.width?l.length+' × '+l.width+' mm':l.length+' mm · disco '+l.kerf+' mm')}</small></span><b>{amount(l.qty,unit(l))}{l.panel&&<small>Con despiece · mínimo de BOM</small>}<small>Merma {l.waste} %</small></b></Link>
 {r&&<div className="batch87 hide87"><div>Para {n}<b>{amount(r.l.qty,unit(l))}</b></div><div>Libre<b>{amount(r.available,l.unit)}</b></div><div>Reservable<b>{amount(r.take,unit(l))}</b></div><div>{r.blocked?'Revisar':'Comprar'}<b className={r.request||r.blocked?'amber87':''}>{r.blocked||amount(r.request,l.unit)}</b></div></div>}
 </article>})}</section>
 <aside className="hide87"><section className="box85"><h2>Simular lote</h2><label>Productos a fabricar<input type="number" name="units" min="1" value={n||''} onChange={e=>N(+e.target.value)}/></label>
 {error?<p role="alert">{error}</p>:<><b>{sim.rows.filter(r=>r.request>0).length} {sim.rows.filter(r=>r.request>0).length===1?'material':'materiales'} por comprar</b><p>{sim.rows.filter(r=>r.blocked).length} por verificar · El cálculo usa el saldo libre. Simular no mueve stock.</p></>}
 {live&&edit?<form onSubmit={e=>{e.preventDefault();send('orden',{...Object.fromEntries(new FormData(e.currentTarget)),rev:v.rev,units:n})}}>
 <label>Orden de producción<input required maxLength={60} name="code" placeholder="Código nuevo de OP"/></label>
 <label>Proyecto<input required name="project" maxLength={80}/></label>
 <label>Entrega prevista<input type="date" name="due"/></label>
 <button className="primary85" disabled={busy||!sim}>Crear OP desde ficha</button><small>Si reutilizas un código, la OP vinculará pedidos y reservas anteriores. Confirma el saldo en Producción.</small></form>:<p>{draft?'Pendiente de publicación por Administración.':!live?'Para fabricar abre la revisión vigente.':'Solo consulta.'}</p>}
 </section>
 {!!ops.length&&<section className="box85"><h3>Órdenes de esta revisión</h3>{ops.map(o=><Link key={o.id} className="need85" to={'/produccion/'+o.id}>{o.code} · {o.project} · {o.bom87.units} ud →</Link>)}</section>}</aside></div></>
}
