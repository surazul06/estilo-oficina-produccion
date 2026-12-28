import {expect,test} from 'bun:test'
import {review} from './reviewQueue'
const sample=()=>({
 imports:[{at:'2026-12-18',filas:[],avisos:['Hoja «ACCESORIOS», fila 55: «Tornillos» no tiene cantidades, se omitió','Largos apartados']}],
 mats:[],pendingLengths:[{n:2},{n:1}],tools:Array.from({length:8},(_,i)=>({id:String(i),review:true}))
})
test('Las alertas de diciembre cuentan medidas, no piezas y no duplican avisos',()=>{
 const d=sample()
 expect(review(d).total).toBe(11)
 expect(review(d).balances.length).toBe(0)
 expect(review({...d,confirmed:{0:0}}).total).toBe(10)
})
test('Las omisiones repetidas se cierran solo con un conteo posterior, incluso si es cero',()=>{
 const d=sample()
 d.imports.push({...d.imports[0]})
 expect(review(d).omitted.length).toBe(1)
 const counted=date=>review({...d,mats:[{nombre:'TORNILLOS',stock:[{cantidad:0,actualizadoEn:date}]}]})
 expect(counted('2026-12-17').omitted.length).toBe(1)
 expect(counted('2026-12-19').omitted.length).toBe(0)
})
test('Se excluyen saldos y avisos de cargas revertidas',()=>{
 const d=sample()
 const batch={...d.imports[0],filas:[{status:'Pendiente'}]}
 expect(review({...d,imports:[batch]}).total).toBe(12)
 expect(review({...d,imports:[{...batch,undone:true}]}).total).toBe(10)
})
