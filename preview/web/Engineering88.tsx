import {useState} from 'react'
import {Link} from 'react-router-dom'
import {urlArchivo} from './subida'
import {boardPlan} from '../server/cuts88.mjs'
import {estimate,requirements,suggestions} from './estimate88'
import {api,totals} from './api'
import {rol} from './sesion'
const num=n=>n.toLocaleString('es-PE',{maximumFractionDigits:4})
const cash=n=>'S/ '+n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})
const date=s=>new Date(s).toLocaleDateString('es-PE',{timeZone:'America/Lima'})
export function Reader({pdf,options,add}){
 const [source,S]=useState(null),[msg,M]=useState(''),[busy,B]=useState(false)
 async function read(e){
  const form=e.currentTarget.form,file=form.elements.namedItem('pdf').files[0]
  let url
  B(true);M('');S(null)
  try{
   if(!file&&!pdf)throw Error('Adjunta un PDF para empezar.')
   const blob=file||await fetch(url=await urlArchivo(pdf)).then(x=>x.blob())
   if(blob.size>4000000)throw Error('Elige un PDF de hasta 4 MB.')
   const lib=await import('pdfjs-dist/legacy/build/pdf.mjs')
   lib.GlobalWorkerOptions.workerSrc=(await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
   const doc=lib.getDocument({data:new Uint8Array(await blob.arrayBuffer()),useSystemFonts:true,isEvalSupported:false,verbosity:0})
   try{
    const full=await doc.promise,fragments=[]
    const limit=Math.min(30,full.numPages)
    for(let page=1;page<=limit;page++){
     const items=(await (await full.getPage(page)).getTextContent()).items
     for(const item of items)if(item.str?.trim())fragments.push({texto:item.str,pagina:page,x:item.transform[4],y:item.transform[5]})
     if(fragments.length>30000)throw Error('Divide el archivo en documentos más pequeños.')
    }
    if(!fragments.length)throw Error('Sin texto seleccionable. Revisa las cotas y agrega los materiales a mano.')
    S(suggestions(fragments,options))
    M(limit+' de '+full.numPages+' páginas leídas. Verifica la unidad, la página y el lote base antes de aplicar.')
   }finally{await doc.destroy()}
  }catch(err){M(err.message?.match(/^(Adjunta|Elige|Sin texto|Divide)/)?err.message:'No se pudo leer el PDF. Comprueba que sea válido y no tenga contraseña.')}
  finally{if(url)URL.revokeObjectURL(url);B(false)}
 }
 return <section className="pdf88"><div className="between85"><div><h3>Lectura asistida del plano</h3><p>Texto seleccionable · Hasta 30 páginas · Solo se aplican los datos que elijas.</p></div>
 <button className="soft85" disabled={busy} type="button" onClick={read}>{busy?'Leyendo…':'Analizar PDF'}</button></div>
 <p role="status">{msg}</p>
 {source&&<>
 {source.dims.map((x,i)=><div key={i} className="between85"><span>Pág. {x.page} · {x.text}</span><button type="button" className="soft85" onClick={e=>{
  const field=e.currentTarget.form.elements.namedItem(x.field)
  if(!field.value||field.value===String(x.value)||confirm('¿Reemplazar '+field.value+' por '+x.value+' mm?')){field.value=String(x.value);M('Medida aplicada · '+x.label+' '+x.value+' mm')}
 }}>Usar {x.label} · {x.value} mm</button></div>)}
 {source.hits.map((h,i)=><article key={i}><small>Pág. {h.page} · {h.text}</small>{h.matches.map(({m,color},j)=>{
  const active=options.some(x=>x.m.id===m.id&&x.color===color)
  return <div key={j} className="between85"><span>{m.nombre} {color} · {m.unidadCompra}</span>
  <button type="button" disabled={!active} className="soft85" onClick={()=>add({mid:m.id,label:m.nombre,unit:m.unidadCompra,type:m.tipo,color,qty:h.qty||'',note:'PDF · pág. '+h.page})}>{active?h.qty?'Agregar cantidad '+h.qty:'Agregar y completar':'En la lista'}</button></div>
 })}</article>)}
 {!source.hits.length&&<p>Sin coincidencias por nombre completo con los materiales disponibles. Usa el buscador de Almacén.</p>}
 <details><summary>Texto extraído · {source.lines.length} líneas</summary><div className="text88">{source.lines.map((x,i)=><p key={i}>{x.page} · {x.text}</p>)}</div></details>
 </>}
 </section>
}
export function Parts({panel,onChange}){
 const put=patch=>onChange({...panel,...patch})
 if(!panel)return <button className="soft85" type="button" onClick={()=>onChange({length:'',width:'',kerf:3,parts:[{name:'',qty:1,l:'',w:''}]})}>＋ Despiece de melamina</button>
 const field=(label,key,obj,change)=><label key={key}>{label}<input required type={key==='name'?'text':'number'} min={key==='kerf'?0:1} max={key==='kerf'?50:30000} maxLength={80} value={obj[key]} onChange={e=>change({[key]:key==='name'||!e.target.value?e.target.value:+e.target.value})}/></label>
 let layout,error
 try{layout=boardPlan(panel,1,1)}catch(e){error=e.message}
 return <section className="pdf88"><div className="between85"><h3>Despiece del lote base · mm</h3><button className="danger85" type="button" onClick={()=>onChange(null)}>Quitar despiece</button></div>
 <div className="fields85">{[['Largo útil','length'],['Ancho útil','width'],['Disco','kerf']].map(([k,f])=>field(k,f,panel,put))}</div>
 {panel.parts.map((p,i)=><div className="part88" key={i}>{[['Pieza','name'],['Cantidad','qty'],['Largo','l'],['Ancho','w']].map(([k,f])=>field(k,f,p,patch=>put({parts:panel.parts.map((x,j)=>i===j?{...x,...patch}:x)})))}
 <button type="button" className="danger85" onClick={()=>put({parts:panel.parts.filter((x,j)=>i!==j)})}>Quitar</button></div>)}
 <button type="button" className="soft85" onClick={()=>put({parts:[...panel.parts,{name:'',qty:1,l:'',w:''}]})}>＋ Añadir pieza</button>
 <p>{layout?layout.sheets.length+' plancha(s) antes de merma. Se respeta como mínimo el consumo declarado en la BOM.':error}</p></section>
}
function Board({line,n,base}){
 const [idx,I]=useState(0)
 const panel=line.panel,layout=boardPlan(panel,n,base),page=Math.min(idx,layout.sheets.length-1)
 return <article><h3>{line.label} {line.color}</h3><p>{layout.parts} piezas · {layout.sheets.length} planchas · {num(+(layout.usage*100).toFixed(1))} % de área útil aprovechada · Disco {panel.kerf} mm</p>
 <div className="between85"><button className="soft85" disabled={!page} onClick={()=>I(page-1)}>Anterior</button><b>Plancha {page+1} de {layout.sheets.length}</b><button className="soft85" disabled={page===layout.sheets.length-1} onClick={()=>I(page+1)}>Siguiente</button></div>
 <svg className="sheet88" viewBox={'0 0 '+panel.length+' '+panel.width} aria-label="Distribución sugerida de piezas">
 <rect width={panel.length} height={panel.width} fill="#e7edf3"/>
 {layout.sheets[page].map((p,i)=><g key={i}><title>{p.name} · {p.l} × {p.w} mm</title><rect x={p.x} y={p.y} width={p.l} height={p.w} fill={['#16645f','#29526b','#90603a'][i%3]} stroke="white" strokeWidth={panel.length/700}/><text x={p.x+p.l/2} y={p.y+p.w/2} fill="white" textAnchor="middle" fontSize={Math.min(p.l/6,p.w/3,panel.length/22)}>{i+1}</text></g>)}
 </svg>
 <small>Plancha útil · {panel.length} × {panel.width} mm</small>
 <div className="text88">{layout.sheets[page].map((p,i)=><p key={i}>{i+1}. {p.name} · {p.l} × {p.w} mm</p>)}</div></article>
}
export function Cutting({v,n,rows}){
 if(!rows.some((r,i)=>r.l.length||v.lines[i].panel))return null
 return <section className="box85 cuts88"><h2>Despiece sugerido · {n} {n===1?'producto':'productos'}</h2><p>Revisa las medidas antes de cortar. Melamina sin giro ni merma adicional en el dibujo. Las barras se calculan enteras cuando hay largo estándar.</p>
 {rows.map((r,i)=>{
  const l=r.l
  if(v.lines[i].panel)return <Board key={i} line={v.lines[i]} n={n} base={v.base}/>
  if(!l.length)return null
  const standard=r.m.standard,per=standard&&Math.floor((standard+l.kerf)/(l.length+l.kerf)),bars=per&&Math.ceil(l.qty/per)
  return <article key={i}><h3>{r.m.nombre} {l.color}</h3><p>{l.qty} cortes × {l.length} mm · disco {l.kerf} mm</p>
  {standard?<><b>{bars} barras de {standard} mm · hasta {per} cortes por barra</b><div className="text88">{Array.from({length:bars},(_,j)=>{
   const count=Math.min(per,l.qty-j*per)
   return <p key={j}>Barra {j+1} · {count} cortes · saldo teórico {standard-count*l.length-(count-1)*l.kerf} mm</p>
  })}</div></>:<p>Confirma el largo comercial. Longitud mínima continua · {num((l.qty*l.length+(l.qty-1)*l.kerf)/1000)} m</p>}
  {r.picks.map(x=><p key={x.pid}>Almacén · {x.n} × {x.length} mm disponibles para {x.cuts} cortes</p>)}</article>
 })}</section>
}
const quantity=(n,u)=>num(n)+' '+(n===1?u:['unidad','par'].includes(u)?u+'es':['pieza','plancha','rollo','juego','caja','barra','bolsa','paquete','tubo'].includes(u)?u+'s':u)
const fields=[['hours','Mano de obra · horas'],['rate','Personal · S/ por hora'],['machineHours','Máquina · horas'],['machineRate','Máquina · S/ por hora'],['overhead','Indirectos · % del directo'],['fixed','Otros costos · S/'],['margin','Margen objetivo · %'],['sale','Venta unitaria · S/ (opcional)']]
const blank=Object.fromEntries(fields.map(([k])=>[k,'']))
function Summary({r}){
 return <div className="summary88">
 <small>Costo unitario estimado · sin IGV</small><strong>{cash(r.unit)}</strong>
 {[['Materiales',r.materials],['Personal',r.labor],['Maquinaria',r.machine],['Indirectos y otros',r.indirect],['Costo del lote',r.total],['Venta sugerida por unidad',r.target],['Venta evaluada por unidad',r.sale],['Utilidad del lote',r.profit]].map(([k,value])=><div key={k}><span>{k}</span><b>{cash(value)}</b></div>)}
 <div><span>Margen sobre venta</span><b>{(Math.round((r.actual+1e-10)*100)/100).toFixed(2)} %</b></div></div>
}
export function Costing({d,p,v,n,rows}){
 const [form,F]=useState(blank),[msg,M]=useState(null),[busy,B]=useState(false)
 if(rol!=='admin'||!rows)return null
 const entries=requirements(d,v,n,totals(d).history)
 const saved=(d.costs88||[]).filter(x=>x.productId===p.id&&x.token===v.token).reverse()
 let report,error
 try{report=estimate(entries,n,form)}catch(e){error=e.message}
 const field=(k,t,placeholder='0')=><label key={k}>{t}<input type="number" min="0" step="any" name={k} value={form[k]??''} placeholder={placeholder} onChange={e=>{F({...form,[k]:e.target.value});M('')}}/></label>
 async function save(){
  try{
   B(true)
   await api('/api/productos/'+p.id+'/cost',{method:'POST',body:JSON.stringify({units:n,token:v.token,form,report})})
   M({n,text:'Estimación registrada. Comprueba la sincronización.'})
  }catch(e){M({n,text:e.message})}finally{B(false)}
 }
 return <section className="cost88 hide87"><div className="head85"><div><h2>Costeo del lote · {n} {n===1?'producto':'productos'}</h2><p>Todos los importes en soles sin IGV. Se valora el consumo completo aunque haya existencias.</p></div></div>
 <div className="grid85"><section className="box85">
 <h3>Materiales y precios de referencia</h3><p>Última compra aprobada del mismo material y color. Sin compra se usa la última cotización. Un precio manual prevalece sobre ambos. Los importes guardados forman parte del documento compartido de prueba.</p>
 {entries.map((r,i)=><article className="rate88" key={i}><div><b>{r.label} {r.l.color}</b>
 <p>{quantity(r.qty,r.l.unit)} {r.bars?'· '+r.bars+' barras':r.l.length?'· mínimo lineal, verificar largos':''}</p>
 {r.source?<Link to={'/pedidos/'+r.source.orderId}>{r.source.tipo==='compra'?'Compra':'Cotización'} · {r.source.proveedor} · {date(r.source.fecha)} · S/ {num(r.price)} →</Link>:<small>Sin precio histórico</small>}</div>
 {field('price'+i,'Manual · S/ por '+r.l.unit,r.price?num(r.price):'Falta precio')}
 <b>{Number(form['price'+i]||r.price)>0?cash(r.qty*Number(form['price'+i]||r.price)):'Pendiente'}</b></article>)}
 <h3>Operaciones y rentabilidad</h3><p>Ingresa horas y costos totales del lote. Usa 0 cuando no correspondan. El margen se calcula sobre la venta. Sin venta indicada se evalúa el precio sugerido.</p>
 <div className="fields85">{fields.map(([k,t])=>field(k,t,k==='sale'?'Usar sugerida':'Completar'))}</div>
 </section><aside>{report?<Summary r={report}/>:<div className="box85"><h3>Costeo incompleto</h3><p role="status">{error}</p></div>}
 {v===p.draft?<p>Publica la ficha para guardar estimaciones.</p>:<button className="primary85" disabled={!report||busy} onClick={save}>Guardar estimación</button>}
 {msg?.n===n&&<p role="status">{msg.text}</p>}</aside></div>
 {!!saved.length&&<div className="box85"><h3>Historial de esta revisión</h3>{saved.map((r,i)=><details key={r.at}><summary>{date(r.at)} · {r.by} · {r.n} ud · {cash(r.unit)} por unidad</summary>
 <Summary r={r}/>{r.items.map((x,j)=><p key={j}>{x.material} {x.color} · {x.source} {x.date&&date(x.date)} · {quantity(x.qty,x.unit)} × S/ {num(x.price)} = {cash(x.amount)}</p>)}
 <p>{fields.map(([k,t])=>t+' · '+(r.form[k]||'—')).join(' / ')}</p></details>)}</div>}
 </section>
}
