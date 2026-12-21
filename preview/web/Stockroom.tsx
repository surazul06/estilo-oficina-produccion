import {saldo101} from './puesto101'
import {esUnidadEntera} from '../../src/domain/unidades'
import {team,storage,write} from './session81'
import {review} from './Review82'
import {useState,useEffect,useRef} from 'react'
import {Link,useLocation,useNavigate} from 'react-router-dom'
import {db,api,demo,totals} from './api'
import {rol} from './sesion'
import {puede} from '../../src/domain/permisos'
import {estadoStock} from '../../src/domain/semaforo-stock'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {NuevoMaterial} from '../../src/web/componentes/NuevoMaterial'
import {Photo} from './WarehouseTools'
import {urlArchivo} from './subida'
import {Control} from './Operations'
import {plan} from './plan'
import icons from './ico.json'
const edit=puede(rol,'stock.editar'),buy=puede(rol,'pedido.crear')
function I({n,size=17}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{__html:icons[n]||icons.box}}/>}
const cat={accesorio:'Accesorios',insumo:'Insumos',pintura:'Pinturas',vidrio:'Vidrios',acrilico:'Acrílicos',melamina:'Melamina',tubo:'Tubos',perfil:'Perfiles',tablero:'Tableros',herramienta:'Herramientas',embalaje:'Embalaje',electrico:'Eléctricos',otro:'Otros'}
const ico={accesorio:'nut',insumo:'package',pintura:'paint-bucket',vidrio:'layers',acrilico:'layers',melamina:'layers',perfil:'ruler',tubo:'cylinder',herramienta:'wrench'}
const states={normal:'Disponible',bajo:'Stock bajo',agotado:'Agotado',sin_dato:'Sin conteo',check:'Revisar'}
const qty=m=>m.stock.length?+m.stock.reduce((n,s)=>n+s.cantidad,0).toFixed(3):null
const pieceCount=pieces=>{const count=pieces.reduce((a,x)=>a+x.n,0);return count+(count===1?' pieza':' piezas')}
const num=n=>n==null?'—':n.toLocaleString('es-PE',{maximumFractionDigits:3})
const unit=u=>({unidad:'ud',plancha:'pl',galón:'gal',pieza:'pz'}[u]||u)
const dt=s=>s?new Date(s.slice(0,10)+'T12:00:00').toLocaleDateString('es-PE',{day:'numeric',month:'short'}).replace('.',''):'Sin fecha'
const label=s=>s.replace(/^GARRUCHAS 1 Y MEDIA C\/ FRENO$/,'Garruchas 1½″ con freno').replace(/^GARRUCHAS 1 Y MEDIA S\/ FRENO$/,'Garruchas 1½″ sin freno').replace(/^PASACABLE CIRCULAR PESTILLOS$/,'PESTILLOS').replace(/^CHAPAS (?=CANOPLA|ESTOBOLES|PISTONES)/,'').replace(/^CIERRE LENTO (?=CORREDOR|SOPORTE)/,'').replace(/^[A-ZÁÉÍÓÚÑ ]+$/,x=>x[0]+x.slice(1).toLowerCase()).replace(/^[A-ZÁÉÍÓÚÑ ]{4,}/,x=>x[0]+x.slice(1).toLowerCase()).replace('Alumnio','Aluminio').replace('Acrilico','Acrílico').replace('Zocalo','Zócalo').replace(' led',' LED')
export function Pic({m}){
 const excel=null
 const [src,set]=useState(m.imagenUrl||excel)
 useEffect(()=>{if(m.archivoId){let u,disposed=false;set(null);urlArchivo(m.archivoId).then(v=>{if(disposed)return URL.revokeObjectURL(v);u=v;set(v)}).catch(()=>{if(!disposed)set(null)});return()=>{disposed=true;if(u)URL.revokeObjectURL(u)}}set(m.imagenUrl||excel)},[m.archivoId,m.imagenUrl,excel])
 return <span className="art7">{src?<img loading="lazy" src={src} onError={()=>set(null)} alt={label(m.nombre)}/>:<span className="placeholder82" aria-hidden="true"><I n="box" size={32}/><span>{cat[m.tipo]||'Material'}</span></span>}<small>{src?m.photo?.source==='Excel'?'Excel':m.photo?.state||'Referencia':'Sin foto'}</small></span>
}
function Flag({s}){return <span className={'vflag '+s}>{states[s]}</span>}
function group(d,m){
 const refs=d.imports?.filter(b=>!b.undone).flatMap(b=>b.filas.filter(f=>f.materialId===m.id&&!['Pendiente','Conservado'].includes(f.status)).map(f=>({...f,file:b.name})))||[]
 const f=refs[0],held=d.pendingLengths.some(x=>x.mid===m.id),pp=m.stock.map(s=>plan(d,m,s.color)),status=held?'check':!m.stock.length?'sin_dato':qty(m)===0?'agotado':pp.some(x=>x.available<=x.min)?'bajo':'normal'
 return {m,f,status,held,refs,total:qty(m),reserved:pp.reduce((a,x)=>a+x.res,0),pieces:d.pieces.filter(x=>x.mid===m.id&&x.n)}
}
function History({f}){
 const a=f.serie
 if(!a?.length)return null
 const max=Math.max(1,...a.map(x=>x[1])),min=Math.min(...a.map(x=>x[1])),diff=a.at(-1)[1]-a[0][1]
 const xy=a.map((x,i)=>[4+272*i/Math.max(a.length-1,1),9+(max-x[1])*49/Math.max(1,max-min)])
 return <div className="vchart"><div className="vbetween"><strong>Conteos en Excel</strong><span>{diff>0?'+':''}{num(diff)} {unit(f.unidad)}</span></div>
 <svg viewBox="0 0 280 70" role="img" aria-label={'De '+a[0][1]+' a '+a.at(-1)[1]}>
 <defs><linearGradient id="area" x2="0" y2="1"><stop stopColor="#228d75" stopOpacity=".24"/><stop offset="1" stopColor="#228d75" stopOpacity="0"/></linearGradient></defs>
 <path d={'M4 70 L'+xy.join(' L')+' L276 70 Z'} fill="url(#area)"/><polyline points={xy.join(' ')} stroke="#16866d" strokeWidth="2.4" fill="none" strokeLinejoin="round"/>{xy.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3.3" fill="#16866d" stroke="white"><title>{dt(a[i][0])+' · '+a[i][1]}</title></circle>)}</svg>
 <div className="vbetween"><span>{dt(a[0][0])} · {a[0][1]}</span><span>{dt(a.at(-1)[0])} · {a.at(-1)[1]}</span></div>
 <details><summary>Ver {a.length} conteos diarios</summary>{a.map(([date,n,c])=><div key={c} className="vbetween"><span>{dt(date)} · {c}</span><b>{n}</b></div>)}</details></div>
}
function Detail({r,d,close}){
 const {m,f,status,held,pieces,total,refs,reserved}=r
 const activity=(d.activity83||[]).filter(x=>x.mid===m.id),linear=['perfil','tubo'].includes(m.tipo)&&m.unidadCompra==='m'
 const free=total===null?null:+(total-reserved).toFixed(4)
 const [tab,set]=useState('Ficha'),[err,error]=useState(''),[delta,D]=useState('Salida'),[idx,S]=useState(0)
 const [cantidad,C]=useState('')
 const variante=m.stock[idx],res=plan(d,m,variante?.color).res
 const futuro=saldo101(variante?.cantidad||0,res,delta,cantidad)
 useEffect(()=>{C('');error('')},[tab,idx,delta])
 const moves=(d.moves||[]).filter(x=>x.mid===m.id),open=d.orders.filter(x=>!x.cancelado&&x.lineas.some(l=>l.materialId===m.id&&l.cantidad>(l.recibido||0)+1e-9))
 async function update(e){
 e.preventDefault();const a=new FormData(e.currentTarget),note=String(a.get('nota')||'').trim(),n=Number(a.get('n'))
 try{
 if(tab==='Ubicación')await api('/api/materiales/'+m.id,{method:'PATCH',body:JSON.stringify({ubicacion:String(a.get('loc')).trim()||null})})
 else{
 if(!note)throw Error('Indica el motivo o la OP.')
 const {move}=await import('./inventory'),{key}=await import('./api')
 const z=db(),v=z.mats.find(x=>x.id===m.id),s=v.stock[idx]
 if(s?.cantidad!==m.stock[idx]?.cantidad||s?.color!==m.stock[idx]?.color)throw Error('El saldo cambió. Vuelve a abrir la ficha.')
 const q=delta==='Conteo manual'?n:+((s?.cantidad||0)+(delta==='Salida'?-n:n)).toFixed(3)
 if(q<0)throw Error('La salida supera el saldo disponible.')
 const entry=move(z,v,s?.color||String(a.get('color')||'').trim()||null,q,delta,note)
 entry.project=String(a.get('project')||'').trim();entry.op=String(a.get('op')||'').trim()
 write(JSON.stringify(z));window.dispatchEvent(new CustomEvent('saved',{detail:'Saldo actualizado en esta copia'}))
 }
 error('');set('Ficha')
 }catch(ex){error(ex.message)}
 }
 return <div className="vdetail">
 <div className="vbetween"><span className="vlabel">{cat[m.tipo]}</span><button aria-label="Cerrar ficha" onClick={close}><I n="x"/></button></div>
 <h2>{label(m.nombre)}</h2>{tab==='Ficha'&&<Pic m={m}/>}
 <div className="vsaldo"><span><b>{num(free)}</b> {total!==null&&(free!==1?({unidad:'unidades',plancha:'planchas',caja:'cajas',par:'pares',bolsa:'bolsas',balde:'baldes',galón:'galones'}[m.unidadCompra]||m.unidadCompra):m.unidadCompra)} {total===null?'':free===1?'libre':'libres'}</span><Flag s={status}/></div>
 <div className="split83">{[['Físico',total],['Reservado',reserved],['En pedido',m.stock.reduce((n,s)=>n+plan(d,m,s.color).inbox,0)]].map(([s,n])=><div key={s}>{s}<b>{num(n)}</b></div>)}</div>
 {m.stock.some(x=>x.color)&&<p>{m.stock.map(x=>(x.color||'Sin color')+' · '+num(x.cantidad)).join(' / ')}</p>}
 {held&&<div className="vwarn">Hay largos pendientes de confirmar. El saldo excluye esas piezas.</div>}
 {f?.piezas&&!held&&<p>Sin fecha de conteo en el Excel.</p>}

 <div className="vactions"><Link className="vbtn" to={'/almacen/movimientos/kardex/'+m.id}>Kardex</Link>{linear?<Link className="vmain" to={'/almacen/retazos/'+m.id}>Ver piezas y cortar</Link>:edit&&total===null&&<button className="vmain" onClick={()=>{D('Conteo manual');set('Movimiento')}}>Registrar conteo</button>}{buy&&<Link className="vbtn" to={'/pedidos/nuevo?material='+encodeURIComponent(m.id)}><I n="shopping-cart"/>Pedir</Link>}</div>
 {edit&&!linear&&total!==null&&<div className="fast83">{['Entrada','Salida','Conteo manual','Ubicación'].map(k=><button key={k} onClick={()=>{error('');D(k);set(k==='Ubicación'?k:'Movimiento')}}>{k==='Conteo manual'?'Ajustar':k==='Ubicación'?'Trasladar':k}</button>)}</div>}
 {m.tipo==='melamina'&&<Link className="vlink" to={'/almacen/retazos/'+m.id}>Planchas y retazos →</Link>}
 <div className="vtabs">{['Ficha','Historial','Foto'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{set(t);error('')}}>{t}</button>)}</div>
 {tab==='Ficha'&&<><Control d={d} m={m}/>
 <button className="vbetween vloc" disabled={!edit} onClick={()=>set('Ubicación')}><span><I n="map-pin"/>{m.ubicacion||'Sin ubicación'}</span>{edit&&<I n="pencil" size={14}/>}</button>
 {f?<><Link to="/almacen/importaciones" className="vsource"><I n="file-spreadsheet" size={22}/><div><strong>{f.file}</strong><small>{f.hoja} · {f.cell||'Fila '+f.fila}</small><small>{dt(f.fecha)} · {num(f.cantidad)} {unit(f.unidad)} en origen</small></div><I n="chevron-right"/></Link>
 {f.fecha&&Date.now()-Date.parse(f.fecha)>30*86400000&&<div className="vwarn">Conteo de hace más de 30 días. Verifica su vigencia antes de usar el saldo.</div>}
 {f.piezas&&<p>{pieceCount(pieces)} · {num(total)} m</p>}
 <History f={f}/></>:<p>Ficha independiente del Excel. La cantidad se registra en Almacén.</p>}
 {open.map(o=><Link className="vlink" key={o.id} to={'/pedidos/'+o.id}>Pedido pendiente · {o.proyecto||'Reposición'} →</Link>)}
 </>}
 {tab==='Foto'&&<Photo id={m.id} done={()=>set('Ficha')}/>}
 {tab==='Historial' &&<div className="vlog"><Link className="vlink" to={'/almacen/movimientos/kardex/'+m.id}>Kardex completo y CSV →</Link>{activity.map((x,i)=><p key={i}><b>{x.text}</b><br/>{dt(x.at)} · {x.by}</p>)}{moves.map(x=><p key={x.id}><b>{x.kind} · {num(x.before)} → {num(x.after)}</b><br/>{dt(x.at)} · {x.by} · {x.note}</p>)}{refs.map((x,i)=><p key={i}><b>{x.file} · {num(x.cantidad)} {x.unidad}</b><br/>{dt(x.fecha)} · {x.hoja} · fila {x.fila}</p>)}{!activity.length&&!moves.length&&!refs.length&&<p>Aún no hay movimientos.</p>}</div>}
 {['Movimiento','Ubicación'].includes(tab)&&<form onSubmit={update} className="vform" data-draft84="true"><strong>{tab}</strong>
 {tab==='Ubicación'?<input placeholder="Ej. Rack B · 03" name="loc" defaultValue={m.ubicacion||''}/>:<>
 <select aria-label="Operación" value={delta} onChange={e=>D(e.target.value)}>{(total===null?['Conteo manual']:['Entrada','Salida','Devolución','Conteo manual']).map(x=><option key={x}>{x}</option>)}</select>
 {m.stock.length>1&&<select aria-label="Variante" value={idx} onChange={e=>S(+e.target.value)}>{m.stock.map((s,i)=><option value={i} key={i}>{s.color} · {s.cantidad}</option>)}</select>}
 {total===null&&<input name="color" placeholder="Color o acabado"/>}
 <label>{delta==='Conteo manual'?'Saldo contado':'Cantidad'} ({m.unidadCompra})<input name="n" value={cantidad} onChange={e=>C(e.target.value)} type="number" required inputMode={esUnidadEntera(m.unidadCompra)?'numeric':'decimal'} step={esUnidadEntera(m.unidadCompra)?1:0.001} min={delta==='Conteo manual'?0:esUnidadEntera(m.unidadCompra)?1:0.001} placeholder={delta==='Conteo manual'?'Saldo contado':'Cantidad en '+m.unidadCompra}/></label>
 <output className="saldo101" data-error={futuro?.libre<0} aria-live="polite">Físico {num(variante?.cantidad)} → {num(futuro?.fisico)} · Reservado {num(res)} · Libre al guardar {num(futuro?.libre)} {unit(m.unidadCompra)}{futuro?.libre<0&&<b>El saldo no cubre la salida o las reservas.</b>}</output>
 <label>Responsable o motivo<input name="nota" required maxLength={120} placeholder="Responsable o motivo"/></label>
 <details><summary>Vincular una orden o proyecto</summary><input name="op" list="ops101" maxLength={60} placeholder="Orden de producción (opcional)"/><datalist id="ops101">{(d.production86||[]).map(x=><option key={x.id} value={x.code}>{x.project}</option>)}</datalist><input name="project" maxLength={80} placeholder="Proyecto (opcional)"/></details>
 {delta==='Devolución'&&<Link to="/almacen/movimientos/reservas">Para devolver una entrega reservada, usa Reservas → Con entregas</Link>}</>}
 {err&&<p role="alert">{err}</p>}<button className="vmain" disabled={tab==='Movimiento'&&futuro?.libre<0}>{team?'Guardar cambio':'Guardar en esta copia'}</button><button type="button" onClick={()=>set('Ficha')}>Cancelar</button></form>}
 </div>
}
export function Warehouse(){
 const d=db();totals(d)
 const init=useLocation().pathname.split('/')[2],from=init&&d.mats.find(x=>x.id===init)
 const [selected,pick]=useState(from?.id),[opened,expand]=useState(!!from),[q,search]=useState(''),[family,filter]=useState(''),[scope,change]=useState('all'),[sort,order]=useState('visual'),[extra,more]=useState(false)
 const [mode,view]=useState(localStorage.getItem('view7')||'compact'),grid=mode!=='list'
 const list=d.mats.map(m=>group(d,m)),b=d.imports?.find(x=>!x.undone),filters=[
 ['all','Catálogo','boxes',()=>true],['excel','Desde Excel','file-spreadsheet',x=>!!x.f],['agotado','Agotados','package-x',x=>x.status==='agotado'],['bajo','Stock bajo','triangle-alert',x=>x.status==='bajo'],['check','Fichas por revisar','circle-alert',x=>x.held||x.total===null||d.imports?.some(y=>!y.undone&&y.filas.some(f=>f.status==='Pendiente'&&f.materialId===x.m.id))]]
 const [loc,place]=useState(''),[stock,availability]=useState('')
 const locations=[...new Set(d.mats.map(m=>m.ubicacion).filter(Boolean))].sort()
 const matches=filters.find(x=>x[0]===scope)[3]
 const visible=list.filter(x=>matches(x)&&(!loc||(loc==='-'?!x.m.ubicacion:x.m.ubicacion===loc))&&(!stock||(stock==='free'?x.total>x.reserved:stock==='reserved'?x.reserved>0:stock==='missing'?!x.m.archivoId&&!x.m.imagenUrl:x.status===stock))&&(!family||family===x.m.tipo)&&norm([x.m.nombre,cat[x.m.tipo],x.m.ubicacion,x.f?.cell,...x.m.stock.map(y=>y.color)].join(' ')).includes(norm(q)))
 if(sort==='visual'){
 const rank=x=>x.m.archivoId||x.m.imagenUrl?0:x.total==null?2:1
 visible.sort((a,b)=>rank(a)-rank(b))
 }
 if(sort==='name')visible.sort((a,b)=>a.m.nombre.localeCompare(b.m.nombre,'es'))
 if(sort==='status')visible.sort((a,b)=>['agotado','check','bajo','sin_dato','normal'].indexOf(a.status)-['agotado','check','bajo','sin_dato','normal'].indexOf(b.status))
 const openCount=review(d).total
 const chosen=visible.find(x=>x.m.id===selected)||visible[0]
 function reset(v='all'){change(v);place('');availability('');search('');filter('');expand(false)}
 const mobileDialog=useRef(null)
 useEffect(()=>{const el=mobileDialog.current;if(opened&&chosen){if(!el.open){el.showModal();el.scrollTop=0}}else el.close()},[opened,chosen?.m.id])
 const detail=chosen&&<Detail key={chosen.m.id} r={chosen} d={d} close={()=>{expand(false);pick(null)}}/>
 return <section className="v5 seven">
 <div className="vtop"><div><h1>Catálogo de materiales</h1><div className="vmeta">{b?<Link to="/almacen/importaciones"><I n="file-spreadsheet" size={15}/>{b.name}</Link>:d.sample?'Datos de ejemplo':team?'Inventario del equipo':'Inventario local'}<span>· {team?'Equipo de prueba':d.sample?'Demostración':'Copia local'}</span></div></div>
 <div className="vactions"><button className="vbtn" onClick={()=>more(!extra)} aria-label="Más opciones" aria-expanded={extra}>•••</button><Link className="vmain" to="/almacen/importaciones"><I n="upload"/>Importar Excel</Link></div></div>
 {extra&&<div className="vextras"><div className="vactions">{edit&&<Link to="/almacen/csv" className="vbtn">Cargar CSV</Link>}{buy&&<Link className="vbtn" to="/pedidos/nuevo">Nuevo pedido</Link>}{edit&&<Link className="vbtn" to="/edicion">Edición rápida</Link>}</div>{edit&&<NuevoMaterial alCrear={()=>more(false)}/>}</div>}
 {team&&openCount>0&&<Link className="inbox82" to="/almacen/importaciones"><b>{openCount} {openCount===1?'revisión abierta':'revisiones abiertas'}</b><span>Ver pendientes de Almacén →</span></Link>}
 <div className="launch84"><Link to="/almacen/movimientos">Kardex</Link><Link to="/almacen/movimientos/reservas">Reservas · {(d.reservas||[]).filter(r=>!r.closed).length}</Link><Link to="/almacen/movimientos/conteo">Conteo físico</Link><Link to="/almacen/movimientos/ubicaciones">Ubicaciones</Link><Link to="/almacen/movimientos/etiquetas">Etiquetas</Link><Link to="/almacen/escanear">Escanear ↗</Link></div>
 <div className="vstats">{filters.map(([key,title,ic,fn])=><button key={key} aria-pressed={scope===key} className={'vs '+key} onClick={()=>reset(key)}><I n={ic} size={19}/><span><span className="vlong">{title}</span><span className="vshort">{{all:'Todos',excel:'Excel',agotado:'Agotados',bajo:'Bajos',check:'Sin validar'}[key]}</span></span><b>{list.filter(fn).length}</b></button>)}</div>
 <div className="bar7"><div className="vlist">
 <div className="vtools"><label><I n="search"/><input type="search" aria-label="Buscar material" placeholder="Buscar material, color o ubicación" value={q} onChange={e=>{search(e.target.value)}}/></label><select aria-label="Familia" value={family} onChange={e=>filter(e.target.value)}><option value="">Familias</option>{Object.entries(cat).map(([k,t])=>list.some(x=>x.m.tipo===k)&&<option value={k} key={k}>{t}</option>)}</select><select aria-label="Ordenar" value={sort} onChange={e=>order(e.target.value)}><option value="visual">Destacados</option><option value="excel">Orden Excel</option><option value="name">Nombre A–Z</option><option value="status">Prioridad</option></select>
 <div className="switch7">{[['compact','Compacta'],['grid','Amplia'],['list','Lista']].map(([k,label])=><button key={k} aria-label={label} title={label} aria-pressed={mode===k} onClick={()=>{view(k);localStorage.setItem('view7',k)}}>{k==='compact'?<svg width="17" height="17" viewBox="0 0 18 18" fill="currentColor">{Array.from({length:9},(_,i)=><rect key={i} x={1+i%3*6} y={1+Math.floor(i/3)*6} width="4" height="4" rx="1"/>)}</svg>:<I n={k==='grid'?'layout-grid':'list'}/>}</button>)}</div></div>
 {scope==='check'&&<p className="muted82">Estas fichas tienen saldos sin contar, medidas observadas o diferencias. Las herramientas y las filas omitidas se revisan en Excel.</p>}
 <div className="extra83"><select value={loc} aria-label="Filtrar ubicación" onChange={e=>place(e.target.value)}><option value="">Ubicaciones</option><option value="-">Sin ubicación</option>{locations.map(l=><option key={l}>{l}</option>)}</select>
 <select aria-label="Disponibilidad" value={stock} onChange={e=>availability(e.target.value)}><option value="">Disponibilidad</option><option value="free">Con saldo libre</option><option value="reserved">Con reserva</option><option value="sin_dato">Sin conteo</option><option value="missing">Sin foto</option></select>
 <Link to="/almacen/identificacion">Fotos · {list.filter(x=>!x.m.archivoId&&!x.m.imagenUrl).length} sin imagen →</Link></div>
 <div className="quick7"><b>{visible.length} resultados · saldo libre</b>{(q||family||loc||stock||scope!=='all')&&<button onClick={()=>reset()}>Limpiar filtros ×</button>}<Link to="/almacen/retazos">Piezas y retazos →</Link></div>
 {grid?<div className={'catalog7 '+mode}>{visible.map(({m,f,status,total,reserved,pieces})=><button className="card7" key={m.id} onClick={()=>{pick(m.id);expand(true)}}>
 <Pic m={m}/><span className="body7"><span className="family7">{cat[m.tipo]||m.tipo}{m.stock[0]?.color?' · '+m.stock[0].color:''}</span><strong>{label(m.nombre)}</strong>
 <span className="free7"><b>{num(total==null?null:total-reserved)} <small>{total!=null&&(m.unidadCompra==='plancha'?(total-reserved===1?'plancha':'planchas'):unit(m.unidadCompra))}</small></b><Flag s={status}/></span>
 <span className="foot7">{reserved?num(reserved)+' en reserva':pieces.length?pieceCount(pieces):m.ubicacion||f?.cell&&'Origen · '+f.cell||'Ver ficha'}<I n="chevron-right" size={15}/></span></span></button>)}</div>:<>
 
 <div className="vrow vh"><span>Material · {visible.length}</span><span>Libre</span><span>Estado</span><span/></div>
 <div className="vrows">{visible.map(({m,f,total,status,pieces,reserved})=><button key={m.id} className="vrow" aria-pressed={!!selected&&chosen?.m.id===m.id} onClick={()=>{pick(m.id);expand(true)}}>
 <span className="vname"><Pic m={m}/><span><b>{label(m.nombre)}</b><small>{reserved?'Total '+num(total)+' · ':''}{cat[m.tipo]}{m.stock[0]?.color?' · '+m.stock[0].color:''}{m.ubicacion?' · '+m.ubicacion:pieces.length?' · '+pieces.reduce((a,p)=>a+p.n,0)+' pz':''}</small></span></span>
 <span className="vtotal">{num(total==null?null:total-reserved)} <small>{total!==null&&unit(m.unidadCompra)}</small></span><Flag s={status}/><I n="chevron-right" size={15}/></button>)}
 </div></>}
 {!visible.length&&<div className="vempty">Sin coincidencias. <button onClick={()=>reset()}>Limpiar filtros</button></div>}
 </div></div>
 <dialog ref={mobileDialog} className="vdialog" onClick={e=>{if(e.target===mobileDialog.current)expand(false)}} onCancel={()=>expand(false)}>{opened&&detail}</dialog>
 </section>
}
