// Fixed grain direction, guillotine split along length then width. Not an optimizer.
const valid=n=>Number.isInteger(n)&&n>0&&n<=30000
export function boardPlan(panel,n,base){
 const {length,width,kerf,parts}=panel
 if(!valid(length)||!valid(width)||!Number.isInteger(kerf)||kerf<0||kerf>50||!parts?.length)throw Error('Revisa la plancha, el disco y las piezas.')
 const pieces=[]
 for(const p of parts){
  if(!p.name?.trim()||!valid(p.l)||!valid(p.w)||!valid(p.qty)||p.l>length||p.w>width)throw Error('Revisa las piezas. Deben caber sin girar en la plancha.')
  const qty=Math.ceil(p.qty*n/base)
  if(qty+pieces.length>2000)throw Error('Divide el lote para calcular hasta 2 000 piezas por material.')
  for(let i=0;i<qty;i++)pieces.push(p)
 }
 pieces.sort((a,b)=>b.l*b.w-a.l*a.w)
 const sheets=[],free=[]
 for(const p of pieces){
  let idx=-1
  for(let i=0;i<free.length;i++){
   const r=free[i]
   if(r.l>=p.l&&r.w>=p.w&&(idx<0||r.l*r.w<free[idx].l*free[idx].w))idx=i
  }
  if(idx<0){idx=free.length;free.push({x:0,y:0,l:length,w:width,s:sheets.length});sheets.push([])}
  const [r]=free.splice(idx,1)
  sheets[r.s].push({...p,x:r.x,y:r.y})
  if(r.l>p.l+kerf)free.push({...r,x:r.x+p.l+kerf,l:r.l-p.l-kerf})
  if(r.w>p.w+kerf)free.push({...r,y:r.y+p.w+kerf,l:p.l,w:r.w-p.w-kerf})
 }
 return {sheets,parts:pieces.length,usage:pieces.reduce((s,p)=>s+p.l*p.w,0)/(sheets.length*length*width)}
}
