import {test,expect} from 'bun:test'
import {avisos98,resumen98,historia98} from './gestion98'
const o={id:'o',projectId94:'a',project:'Igual',code:'OP-1',due:'2026-12-20',at:'2026-12-18T10:00:00Z'}
const j={o,done:false,turns:[],rows:[{m:{id:'m',nombre:'Bisagra'},l:{unit:'unidad'},request:4,left:6,incoming:2}],cost:{total:120,base:{total:100}}}
const d={orders:[],moves:[],asignaciones97:[{op:'o',area:'almacen',id:'ana'}]}
test('V9.8 · separa compra adicional y recepción pendiente, respeta fecha de Lima y cierre',()=>{
 const a=avisos98(d,[j],'2026-12-21T10:00')
 expect(a.map(x=>x.tipo)).toEqual(['Retrasos','Faltantes','En compra'])
 expect(a[1].persona).toBe('ana')
 expect(a[1].detalle).toContain('4 ud.')
 expect(avisos98(d,[{...j,rows:[]}],'2026-12-20T23:59')).toHaveLength(0)
 expect(avisos98(d,[{...j,done:true,o:{...o,closed:true}}],'2026-12-22T00:01')).toHaveLength(0)
})
test('V9.8 · separa proyectos homónimos, excluye anulaciones y no inventa costos',()=>{
 const jobs=[j,{...j,o:{...o,id:'b',code:'OP-2',projectId94:'b'},cost:{total:null}}]
 const datos={...d,orders:[{id:'p',productionId:'o',lineas:[{compras:[{total:45,pagado:20},{total:500,anulada:true}]}]},{id:'x',cancelado:true,lineas:[]}]}
 const s=resumen98(datos,jobs,'p:a')
 expect(s.jobs.length).toBe(1)
 expect(s.compras).toBe(45)
 expect(s.saldo).toBe(25)
 expect(s.desvio).toBe(20)
 expect(resumen98(datos,jobs,'p:b').real).toBe(null)
 expect(resumen98(datos,jobs,'').conCosto).toBe(1)
})
test('V9.8 · movimientos por OP, pedido y recepción sin mezclar códigos ni duplicar',()=>{
 const datos={...d,moves:[{op:'OP-1',kind:'Salida',at:'2026-12-20'},{op:'OP-10',kind:'Salida',at:'2026-12-21'}],orders:[{id:'abc',productionId:'o',creadoEn:'2026-12-19',lineas:[{compras:[{fecha:'2026-12-19',recepciones:[{fecha:'2026-12-20',cantidad:2}]}]}]}]}
 const h=historia98(datos,[j],false)
 expect(h.filter(x=>x.titulo.includes('Salida'))).toHaveLength(1)
 expect(h.filter(x=>x.titulo.includes('Recepción'))).toHaveLength(1)
 expect(h.at(-1).titulo).toContain('OP-1')
})
import {inspect} from './overview90'
test('V9.8 · calcula la necesidad desde las líneas reales de una OP',()=>{
 const datos={...d,mats:[{id:'m',nombre:'Bisagra',unidadCompra:'unidad',stock:[{cantidad:4}]}],production86:[{...o,lines:[{mid:'m',qty:9,unit:'unidad'}]}],pieces:[],imports:[],tools:[],pendingLengths:[],reservas:[]}
 const r=inspect(datos,'2026-12-20T10:00')
 expect(avisos98(datos,r.jobs,'2026-12-20T10:00')[0].detalle).toBe('Solicitar 5 ud.')
})
test('V9.8 · vencimiento de compra según día de Lima y saldo tras recepción parcial',()=>{
 const k={fecha:'2026-12-20T01:00:00Z',plazoDias:1,cantidad:10,recibido:6,proveedor:'A'}
 const datos={...d,orders:[{lineas:[{material:'Perno',unidad:'unidad',compras:[k]}]}]}
 expect(avisos98(datos,[],'2026-12-20T19:00')).toHaveLength(0)
 expect(avisos98(datos,[],'2026-12-21T00:00')[0].detalle).toContain('4 ud.')
 k.recibido=10
 expect(avisos98(datos,[],'2026-12-21T01:00')).toHaveLength(0)
})
