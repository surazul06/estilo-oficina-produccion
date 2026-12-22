import {test,expect} from 'bun:test'
import {quote,propose,decideOrder,pending,receive,reverseReceipt,shortages,stages,validateQty} from './purchasing85'

function fixture(tube=false){
 const m={id:'m',nombre:tube?'Tubo ovalado':'Bisagra',tipo:tube?'tubo':'accesorio',standard:3000,stock:[{cantidad:0,color:null}],unidadCompra:tube?'m':'unidad'}
 const l={id:'l',materialId:m.id,unidad:m.unidadCompra,cantidad:10,color:null,comprado:0,recibido:0,compras:[],cotizaciones:[]}
 const p={id:'ped',proyecto:'Obra',op:'OP',lineas:[l]}
 const d={mats:[m],orders:[p],moves:[],pendingLengths:[],pieces:[],reservas:[]}
 quote(l,{proveedor:{nombre:'Uno'},precioUnitario:10,incluyeIgv:true,cantidadDisponible:10,plazoDias:3})
 const offer={quoteId:l.cotizaciones[0].id,cantidad:10}
 propose(l,offer)
 const decision={proposalId:pending(l).id,approve:true}
 function approve(){
  decideOrder(l,decision)
  l.comprado=10
  return Object.assign(l.compras[0],{recibido:0})
 }
 return {d,m,p,l,offer,decision,approve}
}
test('Reposición descuenta pedidos abiertos y respeta unidades enteras',()=>{
 const {d,p}=fixture()
 expect(shortages(d)).toHaveLength(0)
 expect(shortages({...d,orders:[]})[0].need).toBe(4)
 expect(stages(p)).toEqual(['Por aprobar'])
 expect(()=>validateQty('unidad',1.5)).toThrow()
})
test('Una propuesta pendiente requiere decisión única y rechazo motivado',()=>{
 const {l,decision,offer}=fixture()
 expect(()=>propose(l,offer)).toThrow()
 expect(()=>decideOrder(l,{...decision,approve:false})).toThrow()
 decideOrder(l,{...decision,approve:false,reason:'Plazo'})
 expect(()=>decideOrder(l,decision)).toThrow()
 expect(()=>propose(l,{...offer,cantidad:11})).toThrow()
 expect(l.compras).toHaveLength(0)
})
test('Recepción parcial, guía duplicada, exceso, reserva y reversa',()=>{
 const {d,p,m,l,approve}=fixture(),k=approve()
 expect(stages(p)).toEqual(['Por recibir'])
 const add=(cantidad,guia)=>receive(d,p,l,k,{cantidad,guia})
 add(4,'G-01')
 k.recibido=l.recibido=4
 expect(()=>add(4,' g-01 ')).toThrow()
 expect(()=>add(7,'G-02')).toThrow()
 expect(m.stock[0].cantidad).toBe(4)
 expect(d.moves[0].orderId).toBe(p.id)
 d.reservas.push({mid:m.id,color:null,qty:2})
 const undo=()=>reverseReceipt(d,p,l,k,k.recepciones[0])
 expect(undo).toThrow()
 d.reservas=[]
 undo()
 expect(m.stock[0].cantidad).toBe(0)
 expect(undo).toThrow()
})
test('Tubo de 3 metros genera piezas y protege el desglose al anular',()=>{
 const {d,p,m,l,approve}=fixture(true),k=approve()
 const add=length=>receive(d,p,l,k,{cantidad:6,length,pieces:2})
 expect(()=>add(2000)).toThrow()
 add(3000)
 expect(d.pieces[0]).toMatchObject({mid:m.id,n:2,l:3000,full:true})
 d.pieces[0].n=1
 expect(()=>reverseReceipt(d,p,l,k,k.recepciones[0])).toThrow()
 expect(m.stock[0].cantidad).toBe(6)
})
