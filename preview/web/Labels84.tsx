import qr from 'qrcode-generator'
import {useState} from 'react'
import {normalizarTexto as norm} from '../../src/domain/texto'
import {barcode} from './barcode84'
function Tag({m,d}){
 const id=m.name?m.id:'EO-'+m.id,custom=d.bars?.[m.id]
 const a=qr(0,'M');a.addData(id);a.make()
 const image='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(a.createSvgTag(4,16))
 const code=custom||id.toUpperCase(),bars=barcode(code)
 return <article><img src={image} alt={'QR '+id}/><div><b>{m.nombre||m.name}</b><small>{m.ubicacion||m.dept||'Sin ubicación'}</small>
 {bars&&<svg role="img" aria-label="Código 39" width="100%" height="38" viewBox={'0 0 '+bars.width+' 38'} preserveAspectRatio="none"><path d={bars.path}/></svg>}
 <small>{custom||id}</small></div></article>
}
export function Labels({d}){
 const [q,set]=useState(''),[ids,pick]=useState([])
 const all=[...d.mats,...(d.tools||[])],list=all.filter(m=>norm([m.nombre||m.name,m.id,m.dept,m.ubicacion,d.bars?.[m.id]].join(' ')).includes(norm(q)))
 return <><p>Selecciona hasta 24 materiales o herramientas por hoja de trabajo. El QR abre la ficha en Escanear. Para códigos cortos compatibles también se imprime Code 39.</p>
 <div className="top84"><input type="search" placeholder="Material, herramienta o rack" onChange={e=>set(e.target.value)}/><button className="sub" onClick={()=>pick(ids.length?[]:list.slice(0,24).map(m=>m.id))}>{ids.length?'Limpiar':'Seleccionar visibles (máx. 24)'}</button><button disabled={!ids.length} className="action" onClick={()=>window.print()}>Imprimir · {ids.length}</button></div>
 <div className="tags84">{all.filter(m=>ids.includes(m.id)).map(m=><Tag key={m.id} m={m} d={d}/>)}</div>
 {list.map(m=><label key={m.id} className="count84"><span>{m.nombre||m.name}<small>{m.dept||m.ubicacion}</small></span><input type="checkbox" checked={ids.includes(m.id)} disabled={ids.length>=24&&!ids.includes(m.id)} onChange={e=>pick(e.target.checked?[...ids,m.id]:ids.filter(id=>id!==m.id))}/></label>)}</>
}
