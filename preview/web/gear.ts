const base=[]
import {normalizarTexto as norm} from '../../src/domain/texto'
export function readGear(sheets,avisos){
 const s=sheets.find(x=>norm(x.sheet)==='herramientas')
 if(!s)return []
 const rows=s.data,out=[],str=x=>String(x??'').trim(),num=x=>/^\d+(?:\s*UN)?$/i.test(str(x))?parseInt(x):null
 const h=(i,j)=>norm(str(rows[i]?.[j]))
 if(h(3,2)!=='maquinas'||h(18,2)!=='herramientas'||h(18,10)!=='herramientas'||h(19,22)!=='llaves mixtas')throw Error('Cambió la estructura de Herramientas. Revisa los encabezados en C4, C19, K19 y W20.')
 for(const [i,r] of rows.entries()){
  for(const [j,dept] of [[2,i<16?'Máquinas':'Planta 1'],[10,'Planta 2'],[22,'Llaves mixtas']]){
   if(j===2?(i<4||i>=16&&i<19):i<(j===10?19:20))continue
   const name=str(r[j]),count=num(r[j+1]),source=String.fromCharCode(66+j)+(i+1)
   if(!name||count===null){if(name||str(r[j+1]))avisos.push(source+' · '+name+' sin cantidad válida. Se conserva la ficha anterior.');continue}
   const t={name:(j===22?'Llave mixta ':'')+name[0]+name.slice(1).toLowerCase(),count,dept,source,id:'H-'+String.fromCharCode(65+j)+(i+1)}
   if(j===10&&(num(r[7])!==count||h(i,6)!==h(i,10)))Object.assign(t,{review:true,alt:num(r[7]),remark:'Contrastar con '+str(r[6])+' en Planta 2.'})
   if(j===2&&/winchas?\s*5\s*m/i.test(name))Object.assign(t,{review:true,remark:'Comprobar posible duplicado de wincha.'})
   out.push(t)
  }
 }
 if(!out.length)throw Error('Sin herramientas reconocibles. Comprueba las cantidades.')
 return out
}
export function mergeGear(d,b,rows){
 if(!rows.length)return
 const list=structuredClone(d.tools??base),key=t=>t.dept+'|'+norm(t.name)
 b.gear={read:rows.length,changed:0,review:0}
 for(const t of rows){
 const matches=list.filter(x=>key(x)===key(t)),old=matches[0]
 if(matches.length>1||rows.filter(x=>key(x)===key(t)).length>1){b.avisos.push(t.name+' · duplicado, sin aplicar');b.gear.review++;continue}
 if(old)t.id=old.id
 else if(list.some(x=>x.id===t.id))t.id='H-'+crypto.randomUUID().slice(0,8)
 if(t.review)b.gear.review++
 if(old&&old.count===t.count&&!!old.review===!!t.review&&old.alt===t.alt&&old.source===t.source)continue
 if(d.confirmed?.[t.id]!=null||d.gearLog?.some(x=>x.tid===t.id&&!x.end)){
 b.avisos.push(t.name+' · conteo confirmado o préstamo activo. Se conserva el registro local. Excel indica '+t.count);if(!t.review)b.gear.review++;continue}
 if(old)list[list.indexOf(old)]=t
 else list.push(t)
 b.gear.changed++
 }
 if(b.gear.changed){b.prevGear=d.tools||null;b.prevVersion=d.gearVersion;d.tools=list;d.gearVersion=b.id}
}
