import {normalizarTexto as norm} from '../../src/domain/texto'
import {TASA_IGV} from '../../src/domain/precios'
import {expand} from '../server/bom87.mjs'
const match=(x,y)=>norm(x||'')===norm(y||'')
const money=x=>Math.round((x+Number.EPSILON)*100)/100
export function requirements(d,v,n,history){
 return expand(d,v,n).map((l,i)=>{
  const m=d.mats.find(x=>x.id===l.mid)
  const candidates=history.filter(h=>h.materialId===l.mid&&match(l.color,h.color)&&!h.anulada&&h.precioUnitario>0)
  const source=candidates.find(x=>x.tipo==='compra')||candidates.find(x=>x.tipo==='cotizacion')
  const price=source?source.precioUnitario/(source.incluyeIgv?1+TASA_IGV:1):null
  const capacity=l.length&&m.standard?Math.floor((m.standard+l.kerf)/(l.length+l.kerf)):0
  const bars=capacity?Math.ceil(l.qty/capacity):0
  const qty=!l.length?l.qty:bars?bars*m.standard/1000:(l.qty*l.length+(l.qty-1)*l.kerf)/1000
  return {l,qty,bars,source,price,label:v.lines[i].label}
 })
}
export function estimate(rows,n,form){
 const number=(value,label,positive=false)=>{
  const x=Number(value)
  if(value==null||String(value).trim()===''||!Number.isFinite(x)||x<0||x>1e8||positive&&!x)throw Error('Revisa '+label+'.')
  return x
 }
 const items=rows.map((r,i)=>{
  const manual=String(form['price'+i]??'').trim()
  const price=number(manual||r.price,'el precio de '+r.label,true)
  return {material:r.label,color:r.l.color,qty:r.qty,unit:r.l.unit,price,amount:money(price*r.qty),source:manual?'Manual':r.source.tipo+' · '+r.source.proveedor,orderId:manual?null:r.source.orderId,date:manual?null:r.source.fecha}
 })
 const materials=money(items.reduce((s,x)=>s+x.amount,0))
 const labor=money(number(form.hours,'horas de personal')*number(form.rate,'tarifa de personal',+form.hours>0))
 const machine=money(number(form.machineHours,'horas máquina')*number(form.machineRate,'tarifa de máquina',+form.machineHours>0))
 const direct=money(materials+labor+machine)
 const indirect=money(direct*number(form.overhead,'indirectos')/100+number(form.fixed,'otros costos'))
 const total=money(direct+indirect),unit=total/n
 const margin=number(form.margin,'margen objetivo')
 if(margin>=100)throw Error('El margen objetivo debe ser menor a 100 %.')
 const target=Math.ceil((unit/(1-margin/100)-1e-9)*100)/100
 const sale=form.sale?number(form.sale,'precio de venta',true):target
 if(!Number.isSafeInteger(Math.round(total*100))||!Number.isFinite(sale)||sale<=0)throw Error('Revisa los importes del lote.')
 return {items,n,materials,labor,machine,indirect,total,unit,margin,target,sale,profit:money(sale*n-total),actual:100*(sale-unit)/sale}
}
const clean=s=>norm(s).replace(/[^a-z0-9]+/g,' ').trim()
export function suggestions(fragments,options){
 const rows=[]
 for(const f of [...fragments].sort((a,b)=>a.pagina-b.pagina||b.y-a.y||a.x-b.x)){
  let row=rows.at(-1)
  if(!row||row.page!==f.pagina||Math.abs(row.y-f.y)>2){
   row={page:f.pagina,y:f.y,words:[]};rows.push(row)
  }
  row.words.push(f)
 }
 const lines=rows.map(r=>({page:r.page,text:r.words.sort((a,b)=>a.x-b.x).map(x=>x.texto).join(' ').trim()}))
 const dims=[],hits=[]
 for(const {text,page} of lines){
  for(const m of norm(text).matchAll(/\b(ancho|alto|fondo|profundidad)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/g)){
   const value=+(Number(m[2].replace(',','.'))*({mm:1,cm:10,m:1000}[m[3]])).toFixed(6)
   if(Number.isInteger(value)&&value>0)dims.push({field:({ancho:'width',alto:'height'})[m[1]]||'depth',label:m[1],value,text,page})
  }
  const s=' '+clean(text)+' '
  const matches=options.filter(({m})=>clean(m.nombre).length>=4&&s.includes(' '+clean(m.nombre)+' '))
  const qty=norm(text).match(/\b(?:cant(?:idad)?\.?\s*[:=]?\s*)(\d+(?:[.,]\d+)?)/)||norm(text).match(/\b(\d+(?:[.,]\d+)?)\s*(?:uds?|und|unidades|piezas|planchas|cortes)\b/)
  if(matches.length)hits.push({text,page,matches,qty:qty?Number(qty[1].replace(',','.')):null})
 }
 return {lines,dims,hits}
}
