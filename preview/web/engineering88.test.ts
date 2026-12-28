import {test,expect} from 'bun:test'
import {estimate,requirements,suggestions} from './estimate88'
import {boardPlan} from '../server/cuts88.mjs'
import {expand} from '../server/bom87.mjs'
const panel={length:2000,width:1000,kerf:3,parts:[{name:'Puerta',qty:2,l:1000,w:1000}]}
const d={mats:[{id:'x',tipo:'melamina',unidadCompra:'plancha',stock:[{color:'Gris'}]}]}
const v={base:1,lines:[{mid:'x',type:'melamina',unit:'plancha',color:'Gris',qty:1,waste:0,panel}]}
const form={hours:2,rate:20,machineHours:1,machineRate:10,overhead:10,fixed:0,margin:20,sale:120}
test('El disco cambia el número de planchas y el requerimiento de la orden',()=>{
 expect(boardPlan({...panel,kerf:0},1,1).sheets.length).toBe(1)
 expect(boardPlan(panel,1,1).sheets.length).toBe(2)
 expect(expand(d,v,1)[0].qty).toBe(2)
 expect(expand(d,v,4)[0].qty).toBe(8)
 expect(()=>boardPlan({...panel,width:900},1,1)).toThrow()
 expect(()=>boardPlan(panel,1001,1)).toThrow()
})
test('Los cortes no se superponen, respetan los límites y mantienen la orientación',()=>{
 const x=boardPlan({...panel,parts:[{name:'Lado',qty:6,l:620,w:490},{name:'Tapas',qty:4,l:230,w:170}]},1,1)
 expect(x.parts).toBe(10)
 for(const sheet of x.sheets)for(const a of sheet){
  expect(a.x+a.l<=2000&&a.y+a.w<=1000).toBe(true)
  for(const b of sheet)if(a!==b)expect(a.x+a.l+3<=b.x||b.x+b.l+3<=a.x||a.y+a.w+3<=b.y||b.y+b.w+3<=a.y).toBe(true)
 }
})
test('Compra válida del mismo color antes que cotización, sin duplicar IGV',()=>{
 const purchase={tipo:'compra',materialId:'x',color:'Gris',precioUnitario:11.8,incluyeIgv:true,proveedor:'P'}
 const quote={...purchase,tipo:'cotizacion',precioUnitario:8,incluyeIgv:false}
 const rows=requirements(d,v,1,[{...purchase,color:'Azul',precioUnitario:50},{...purchase,anulada:true,precioUnitario:100},quote,purchase])
 const x=estimate(rows,1,form)
 expect(x.materials).toBe(20)
 expect(x.total).toBe(77)
 expect(x.target).toBe(96.25)
 expect(x.profit).toBe(43)
 expect(estimate(rows,1,{...form,price0:'15'}).materials).toBe(30)
 expect(estimate(requirements(d,v,1,[quote]),1,form).materials).toBe(16)
})
test('Datos incompletos o margen imposible impiden cerrar el costeo',()=>{
 const rows=requirements(d,v,1,[])
 expect(()=>estimate(rows,1,form)).toThrow()
 for(const invalid of [{margin:100},{hours:''},{rate:0},{fixed:-1},{sale:-2}])expect(()=>estimate(rows,1,{...form,price0:10,...invalid})).toThrow()
})
test('Costeo de barras completas o longitud mínima con disco',()=>{
 const line={mid:'m',type:'tubo',unit:'m',qty:3,length:1000,kerf:3,waste:0}
 const m={id:'m',tipo:'tubo',unidadCompra:'m',stock:[{}]}
 const req=standard=>requirements({mats:[{...m,standard}]},{base:1,lines:[line]},1,[])[0]
 expect(req(3000)).toMatchObject({bars:2,qty:6})
 expect(req(null).qty).toBe(3.006)
})
test('PDF separa páginas, convierte unidades explícitas y no inventa cantidades',()=>{
 const doc=['Alto 1,8 m','Fondo: 45 cm','Ancho 900 mm','Largo 930','BISAGRAS INTERIORES Cantidad: 2','Bisagras interiores'].map((texto,i)=>({texto,pagina:i+1,x:1,y:1}))
 const r=suggestions(doc,[{m:{nombre:'Bisagras interiores'}}])
 expect(r.dims.map(x=>x.value)).toEqual([1800,450,900])
 expect(r.hits.map(x=>x.qty)).toEqual([2,null])
 expect(r.hits[0].page).toBe(5)
})
