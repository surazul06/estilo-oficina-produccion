import {test,expect} from 'bun:test'
import {coverage,createOP,prepare} from './coverage86'
import {dispatch} from './plan'
import {move} from './inventory'
function sample(tipo='accesorio',cantidad=28){
 const m={id:'m',nombre:'Material',tipo,standard:3000,unidadCompra:tipo==='tubo'?'m':tipo==='melamina'?'plancha':'unidad',stock:[{color:'Gris',cantidad}]}
 const d={mats:[m],pendingLengths:[],orders:[],reservas:[],pieces:[],moves:[]}
 const input={code:'OP-86',product:'Mesa',project:'Piloto',lines:[{mid:'m',color:'Gris',qty:38}]}
 return {d,m,input}
}
test('Reserva solo saldo libre, solicita el faltante una vez y actualiza devoluciones',()=>{
 const {d,m,input}=sample(),o=createOP(d,input)
 prepare(d,o,'reserve')
 expect(coverage(d,o).percent).toBe(73)
 expect(m.stock[0].cantidad).toBe(28)
 expect(()=>prepare(d,o,'reserve')).toThrow()
 const p=prepare(d,o,'purchase')
 expect(p.lineas[0].cantidad).toBe(10)
 d.orders.push({...p,lineas:[{...p.lineas[0],recibido:0,compras:[]}]})
 expect(()=>prepare(d,o,'purchase')).toThrow()
 dispatch(d,d.reservas[0].id,'Entregar',28,'Taller',move)
 expect(coverage(d,o).rows[0].delivered).toBe(28)
 dispatch(d,d.reservas[0].id,'Devolver',2,'Taller',move)
 expect(coverage(d,o).rows[0].take).toBe(2)
 expect(()=>prepare(d,o,'close')).toThrow()
})
test('Otra OP no puede reservar el mismo saldo ni descontar un pedido ajeno',()=>{
 const {d,input}=sample(),o=createOP(d,input)
 prepare(d,o,'reserve')
 const p=prepare(d,o,'purchase')
 d.orders.push({...p,lineas:[{...p.lineas[0],recibido:0,compras:[]}]})
 const second=createOP(d,{...input,code:'OP-87'})
 expect(coverage(d,second).rows[0]).toMatchObject({take:0,request:38,other:10})
 expect(()=>createOP(d,{...input,code:' op-86 '})).toThrow()
})
test('Aprovecha primero el retazo y calcula el espesor de disco y las barras completas',()=>{
 const {d,input}=sample('tubo',4)
 d.pieces=[{mid:'m',l:3000,id:'b',n:1,color:'Gris'},{mid:'m',l:1000,id:'r',n:1,color:'Gris'}]
 Object.assign(input.lines[0],{length:1000,kerf:3,qty:4})
 const o=createOP(d,input),r=coverage(d,o).rows[0]
 expect(r.picks.map(p=>p.pid)).toEqual(['r','b'])
 expect(r.take).toBe(3)
 expect(r.request).toBe(3)
 prepare(d,o,'reserve')
 expect(coverage(d,o).rows[0].locked).toBe(3)
 expect(d.pieces.map(p=>p.n)).toEqual([0,0])
 expect(prepare(d,o,'purchase').lineas[0].cantidad).toBe(3)
})
test('Bloquea largos sin confirmar y cortes mayores al estándar',()=>{
 const {d,input}=sample('tubo',4)
 Object.assign(input.lines[0],{length:3100,kerf:3,qty:4})
 expect(()=>createOP(d,input)).toThrow()
 Object.assign(input.lines[0],{length:800})
 d.pendingLengths.push({mid:'m'})
 const o=createOP(d,input)
 expect(coverage(d,o).state).toBe('Revisar')
 expect(()=>prepare(d,o,'purchase')).toThrow()
})
test('Filtra retazos por medida y color sin sumarlos como planchas',()=>{
 const {d,input}=sample('melamina',1)
 d.pieces=[{mid:'m',l:800,w:500,n:1,color:'Gris'},{mid:'m',l:900,w:500,n:1,color:'Blanco'},{mid:'m',l:550,w:700,n:1,color:'Gris'}]
 Object.assign(input.lines[0],{length:600,width:400,qty:2})
 const r=coverage(d,createOP(d,input)).rows[0]
 expect(r.scraps).toHaveLength(1)
 expect(r.request).toBe(1)
})
test('El cierre requiere entrega, se puede reabrir y queda historial',()=>{
 const {d,input}=sample('accesorio',38),o=createOP(d,input)
 prepare(d,o,'reserve')
 expect(()=>prepare(d,o,'close')).toThrow()
 dispatch(d,d.reservas[0].id,'Entregar',38,'Planta',move)
 prepare(d,o,'close')
 expect(coverage(d,o).state).toBe('Cerrada')
 prepare(d,o,'reopen')
 expect(o.history.length).toBe(1)
 expect(coverage(d,o).state).toBe('Entregada')
})
