import {test,expect} from 'bun:test'
import {reserve,dispatch,plan,checkout,toolState} from './plan'
import {ledger,filterRows,countRows,reconcileCount,relocate,exportCSV} from './ledger84'
import {move} from './inventory'
import {barcode} from './barcode84'
function seed(){
 const m={id:'a',nombre:'Bisagra',tipo:'accesorio',unidadCompra:'unidad',stock:[{color:'Gris',cantidad:28}]}
 return {m,d:{mats:[m],orders:[],moves:[],reservas:[],pieces:[],gearLog:[]}}
}
test('Reservar, entregar parcialmente, devolver y liberar conserva la disponibilidad',()=>{
 const {m,d}=seed()
 const r=reserve(d,m,'Gris','OP84',10,null,'Colegio')
 expect(plan(d,m,'gris').available).toBe(18)
 dispatch(d,r.id,'Entregar',4,'José',move)
 expect(plan(d,m,'Gris')).toMatchObject({total:24,res:6,available:18})
 dispatch(d,r.id,'Devolver',2,'José',move)
 expect(()=>dispatch(d,r.id,'Devolver',3,'José',move)).toThrow()
 dispatch(d,r.id,'Liberar',6,'Fin',move)
 expect(plan(d,m,'Gris')).toMatchObject({total:26,res:0,available:26})
 expect(()=>dispatch(d,r.id,'Entregar',1,'José',move)).toThrow()
 expect(filterRows(ledger(d),{project:'Colegio'})).toHaveLength(4)
 expect(filterRows(ledger(d),{kind:'Salida'})[0].delta).toBe(-4)
})
test('Rechaza cantidades fraccionarias, sobreasignaciones y consumos de una reserva ajena',()=>{
 const {m,d}=seed()
 for(const n of [1.5,29,-1,0,NaN])expect(()=>reserve(d,m,'Gris','OP',n,null)).toThrow()
 reserve(d,m,'Gris','OP',10,null)
 expect(()=>move(d,m,'Gris',9,'Salida')).toThrow()
 expect(m.stock[0].cantidad).toBe(28)
})
test('Tubo oficial de 3 m se entrega y retorna como pieza completa',()=>{
 const {m,d}=seed()
 Object.assign(m,{tipo:'tubo',unidadCompra:'m',stock:[{color:null,cantidad:6}]})
 d.pieces.push({id:'p',mid:'a',n:2,l:3000})
 expect(countRows(d)).toHaveLength(0)
 expect(()=>reserve(d,m,null,'OP',1,null)).toThrow()
 const r=reserve(d,m,null,'OP',3,'p')
 expect(d.pieces[0].n).toBe(1)
 expect(()=>dispatch(d,r.id,'Entregar',1,'Taller',move)).toThrow()
 dispatch(d,r.id,'Entregar',3,'Taller',move)
 expect(m.stock[0].cantidad).toBe(3)
 dispatch(d,r.id,'Devolver',3,'Taller',move)
 expect(m.stock[0].cantidad).toBe(6)
 expect(d.pieces[0].n).toBe(2)
 expect(()=>dispatch(d,r.id,'Devolver',3,'Taller',move)).toThrow()
})
test('El traslado preserva las reservas y descarta conteos desactualizados',()=>{
 const {m,d}=seed()
 reserve(d,m,'Gris','OP',6,null)
 const row=countRows(d)[0]
 relocate(d,m,'Rack A')
 expect(ledger(d)[0].delta).toBe(0)
 expect(()=>reconcileCount(d,[{...row,value:23}],'Acta')).toThrow()
 expect(plan(d,m,'Gris').available).toBe(22)
})
test('No admite un conteo parcial inválido ni duplicados',()=>{
 const {m,d}=seed()
 m.stock.push({color:'Rojo',cantidad:2})
 reserve(d,m,'Rojo','OP',1,null)
 const [a,b]=countRows(d)
 expect(()=>reconcileCount(d,[{...a,value:22},{...b,value:0}],'Acta')).toThrow()
 expect(d.moves.length).toBe(0)
 expect(()=>reconcileCount(d,[{...a,value:22},{...a,value:0}],'Acta')).toThrow()
 reconcileCount(d,[{...a,value:0},{...b,value:3}],'Acta 1')
 expect(d.moves[0].batch).toBe(d.moves[1].batch)
 expect(m.stock[0].cantidad).toBe(0)
})
test('El primer conteo no inventa entradas, las fechas usan Lima y el CSV neutraliza fórmulas',()=>{
 const {m,d}=seed()
 m.stock=[]
 const x=move(d,m,null,3,'Conteo manual','=3+1')
 x.at='2026-12-19T04:59:00Z'
 const rows=filterRows(ledger(d),{start:'2026-12-18',end:'2026-12-18'})
 expect(rows[0].delta).toBeNull()
 expect(exportCSV(rows)).toContain("'=3+1")
})
test('Préstamos pendientes de herramientas reducen las unidades disponibles',()=>{
 const {d}=seed(),t={id:'H-84',count:2}
 checkout(d,t,'Luis',2,'Préstamo','OP','2026-12-20')
 expect(toolState(d,t).free).toBe(0)
 expect(()=>checkout(d,t,'Ana',1,'Préstamo','OP')).toThrow()
 d.gearLog[0].end='2026-12-20'
 expect(toolState(d,t).free).toBe(2)
})
test('Code 39 con márgenes y símbolos válidos',()=>{
 expect(barcode('EO-123').path.match(/M/g)).toHaveLength(40)
 expect(barcode('123*')).toBeNull()
 expect(barcode('123456789012345')).toBeNull()
})
import {flow} from './ledger84'
test('El resumen diferencia recepciones, ajustes e inventario inicial',()=>{
 expect(flow({kind:'Excel',before:null,after:8})).toBe('Inicial')
 expect(flow({kind:'Recepción',before:null,after:2})).toBe('Entrada')
 expect(flow({kind:'Inventario físico',before:28,after:30,delta:2})).toBe('Ajuste')
 expect(flow({kind:'Liberación',before:30,after:30,delta:0})).toBe('Sin cambio')
})
