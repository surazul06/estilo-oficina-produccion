export const oval='Tubo ovalado de aluminio · 1 mm × 3 m'
export const canon=(s:string)=>s.replace(/^TUBO ALUMNIO COLGADOR CORRUGADO$/i,'Tubo aluminio colgador corrugado').replace(/^ANGULOS L ALUMNIO$/i,'Ángulos L aluminio')
export function cut(p,l,w,k){
 if(![l,w,k].every(Number.isInteger)||l<=0||w<0||k<0||l>p.l||w>p.w||Boolean(w)!==Boolean(p.w))return null
 const a=p.l-l-k,b=p.w-w-k
 return (p.w?[[a,p.w],[l,b]]:[[a,0]]).filter(([x,y])=>x>0&&(!p.w||y>0))
}
