import {boardPlan} from './cuts88.mjs'
// Shared by the browser and Preview API. Quantities are fixed-point at 4 decimals.
const norm=x=>(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
const requireValue=(ok,msg)=>{if(!ok)throw Error(msg)}
const count=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000
const whole=u=>['plancha','barra','unidad','pieza','juego','par','caja','paquete','rollo','tubo','bolsa'].includes(norm(u))
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export const current=p=>p.versions.at(-1)
export const title=(p,v,n)=>n+' × '+v.name+' · '+p.sku+' · Rev. '+v.rev
export function expand(d,v,n){
 requireValue(count(n),'Indica un lote de 1 a 1 000 000 de productos enteros.')
 requireValue(count(v.base)&&v.lines?.length,'Indica la cantidad base y agrega materiales.')
 const seen=new Set()
 return v.lines.map(l=>{
  const m=d.mats.find(m=>m.id===l.mid)
  requireValue(m&&m.unidadCompra===l.unit&&m.tipo===l.type&&m.stock.some(s=>norm(s.color)===norm(l.color)),'Revisa en Almacén la unidad y el color de '+l.label+'.')
  const key=JSON.stringify([l.mid,norm(l.color)])
  requireValue(!seen.has(key),'Agrupa cada material y color en una línea.')
  seen.add(key)
  const bar=['tubo','perfil'].includes(m.tipo)&&l.unit==='m'
  const integer=bar||whole(l.unit)
  requireValue(l.qty>0&&l.qty<=1000000&&+l.qty.toFixed(4)===l.qty&&(!integer||count(l.qty)),'Revisa el consumo de '+m.nombre+'. Para fracciones de plancha, aumenta el lote base.')
  requireValue(l.waste>=0&&l.waste<=100&&+l.waste.toFixed(2)===l.waste,'Merma entre 0 y 100 %, con hasta dos decimales.')
  const numerator=BigInt(Math.round(l.qty*10000))*BigInt(n)*BigInt(10000+Math.round(l.waste*100))
  const divisor=BigInt(v.base)*10000n*(integer?10000n:1n)
  const raw=(numerator+divisor-1n)/divisor
  requireValue(raw<=9007199254740991n,'Reduce el lote.')
  let qty=Number(raw)/(integer?1:10000)
  if(l.panel){
   requireValue(m.tipo==='melamina'&&l.unit==='plancha','Despiece incompatible.')
   const count=boardPlan(l.panel,n,v.base).sheets.length
   qty=Math.max(qty,Math.ceil(count*(10000+Math.round(l.waste*100))/10000))
  }
  if(bar){
   requireValue(count(l.length)&&l.length<=(m.standard||30000)&&Number.isInteger(l.kerf)&&l.kerf>=0&&l.kerf<=50,'Revisa el largo y el disco de '+m.nombre+'.')
   requireValue(qty<=500,'Máximo de 500 cortes por material en una OP. Divide el lote.')
  }
  const sheet=m.tipo==='melamina'&&(l.length||l.width)
  if(sheet)requireValue(count(l.length)&&count(l.width),'Completa largo y ancho del retazo o deja ambos vacíos.')
  return {offcut:sheet?{l:l.length,w:l.width}:null,mid:m.id,color:l.color||null,qty,unit:l.unit,length:bar?l.length:null,kerf:bar?l.kerf:null}
 })
}
export function validateSheet(d,v){
 requireValue(v.name?.trim()&&v.family?.trim(),'Indica el modelo y la familia.')
 requireValue([v.width,v.depth,v.height].every(count),'Indica ancho, fondo y alto en milímetros enteros.')
 expand(d,v,v.base)
}
export function updateProduct(d,id,action,input,by,admin){
 const list=d.products87??=[]
 let p=list.find(x=>x.id===id)
 requireValue(!id||p,'Producto no encontrado.')
 const now=new Date().toISOString()
 if(action==='publish'){
  requireValue(admin&&p?.draft&&p.draft.token===input.token,'Revisa el borrador y tus permisos.')
  validateSheet(d,p.draft)
  p.versions.push({...p.draft,approvedBy:by,published:now})
  delete p.draft
  return p
 }
 const sku=input.sku?.trim()
 requireValue(sku&&!list.some(x=>x.id!==id&&norm(x.sku)===norm(sku)),'El código está vacío o ya existe.')
 requireValue(!p||p.sku===sku&&input.token===(p.draft||current(p)).token,'La ficha cambió. Vuelve a abrir el producto.')
 const v={rev:(p?.versions.length||0)+1,token:crypto.randomUUID(),by,at:now}
 for(const k of ['name','family','finish','notes','photo','pdf'])v[k]=(input[k]||'').trim()
 for(const k of ['width','depth','height','base'])v[k]=input[k]
 requireValue(v.name,'Indica el nombre del producto.')
 v.lines=input.lines.map(l=>{
  const m=d.mats.find(x=>x.id===l.mid)
  requireValue(m,'Material desconocido.')
  return {panel:l.panel||null,mid:m.id,label:m.nombre,type:m.tipo,unit:m.unidadCompra,color:l.color||null,qty:l.qty,waste:l.waste,length:l.length,width:l.width,kerf:l.kerf,note:l.note||''}
 })
 if(v.lines.length)expand(d,v,v.base)
 if(!p){p={id:crypto.randomUUID(),sku,versions:[]};list.unshift(p)}
 p.draft=v
 return p
}
export function validateCatalog(data,previous,admin,actor){
 const list=data.products87??[],before=previous.products87??[]
 const codes=new Set(),ids=new Set()
 requireValue(Array.isArray(list),'Catálogo inválido')
 for(const p of list){
  const code=norm(p.sku)
  requireValue(code&&p.id&&!codes.has(code)&&!ids.has(p.id)&&Array.isArray(p.versions)&&(p.draft||p.versions.length),'Producto inválido')
  ids.add(p.id);codes.add(code)
  const old=before.find(x=>x.id===p.id),versions=old?.versions||[]
  requireValue((!old||p.sku===old.sku)&&equal(p.versions.slice(0,versions.length),versions),'Historial alterado')
  if(p.draft)requireValue(p.draft.rev===p.versions.length+1&&p.draft.name?.trim()&&Array.isArray(p.draft.lines),'Borrador inválido')
  for(const v of p.versions.slice(versions.length)){
   requireValue(admin&&v.approvedBy===actor&&v.rev===p.versions.indexOf(v)+1&&v.published,'Publicación sin permiso')
   validateSheet(data,v)
  }
 }
 requireValue(before.every(p=>ids.has(p.id)),'No se puede borrar una ficha')
 for(const op of data.production86||[]){
  const old=previous.production86?.find(x=>x.id===op.id)
  if(old){
   requireValue(equal(old.bom87,op.bom87)&&(!old.bom87||op.product===old.product),'Referencia alterada')
  }else if(op.bom87){
   const {productId,rev,units}=op.bom87,p=list.find(x=>x.id===productId),v=p&&current(p)
   requireValue(v&&v.rev===rev&&op.product===title(p,v,units)&&equal(expand(data,v,units),op.lines),'Orden incompatible con la ficha')
  }
 }
}
