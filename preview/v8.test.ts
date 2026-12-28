import {expect,test} from 'bun:test'
import {reserve,plan,minSet} from './web/plan'
import {move,reconcile,undo} from './web/inventory'
import {mergeGear} from './web/gear'
import {cut} from './web/lotes'
function base(){
 const m={id:'test',nombre:'Material',unidadCompra:'unidad',stock:[{color:null,cantidad:10,actualizadoEn:'2024-01-02T18:00Z'}]}
 return {m,d:{mats:[m],orders:[],pieces:[],tools:[],imports:[],moves:[],reservas:[],pendingLengths:[]}}
}
test('Una reserva disminuye el saldo libre y protege la salida',()=>{
 const {m,d}=base()
 minSet(m,4,10)
 reserve(d,m,null,'OP-test',7)
 expect(plan(d,m,null).need).toBe(7)
 expect(()=>move(d,m,null,2,'Salida')).toThrow()
 expect(m.stock[0].cantidad).toBe(10)
})
test('El saldo se reemplaza y se puede deshacer',()=>{
 const {m,d}=base()
 const b=reconcile(d,[{material:m.nombre,materialId:m.id,color:null,cantidad:20,unidad:'unidad',fecha:'2024-01-03'}],{name:'test'},()=>{})
 expect(m.stock[0].cantidad).toBe(20)
 undo(d,b)
 expect(m.stock[0].cantidad).toBe(10)
})
test('No reemplaza el conteo de una herramienta prestada',()=>{
 const d={tools:[{id:'t',name:'Taladro',dept:'A',count:2}],gearLog:[{tid:'t',qty:1}]}
 mergeGear(d,{avisos:[]},[{id:'t',name:'Taladro',dept:'A',count:0}])
 expect(d.tools[0].count).toBe(2)
})
test('Descuenta el ancho de corte',()=>expect(cut({l:3000,w:0},1000,0,3)).toEqual([[1997,0]]))
