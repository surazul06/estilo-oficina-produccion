import {test,expect} from 'bun:test'
import {despacho103,validar103} from './despacho103'
import {read90} from './access90.mjs'
const op={id:'op',closed:{},bom87:{units:10},lines:[{mid:'m'}]}
const d={production86:[op],mats:[{id:'m',tipo:'melamina'}],plant89:[
 {id:'t',op:'op',kind:'plan',date:'2026-12-21',station:'Armado',worker:'Ana',start:480,duration:60,target:10},
 {id:'s',op:'op',kind:'start',task:'t'},
 {id:'l',op:'op',kind:'log',task:'t',units:6,minutes:30,machineMinutes:0}
].map(x=>({...x,at:'2026-12-21T14:00:00Z',by:'a'}))}
const e={id:'d',op:'op',cantidad:4,documento:'G-1',by:'a',at:'2026-12-21T15:00:00Z'}
test('V10.3 · parcial, exceso, anulación y duplicado',()=>{
 const p={...d,despachos103:[e]}
 expect(despacho103(p,op)).toMatchObject({disponibles:2,pendientes:6,despachadas:4})
 expect(()=>validar103({...p,despachos103:[e,{...e,id:'b',cantidad:3}]},p,'admin','a')).toThrow()
 expect(()=>validar103({...p,despachos103:[e,e]},p,'admin','a')).toThrow()
 expect(()=>validar103(d,p,'admin','a')).toThrow()
 const q={...p,despachos103:[e,{id:'b',op:'op',anula:'d',motivo:'Registro incorrecto',by:'a',at:e.at}]}
 validar103(q,p,'admin','a')
 expect(despacho103(q,op).disponibles).toBe(6)
})
test('V10.3 · permisos, identidad y cantidades terminadas',()=>{
 for(const rol of ['planta','consulta'])expect(()=>validar103({...d,despachos103:[e]},d,rol,'a')).toThrow()
 for(const rol of ['admin','almacen','editor'])validar103({...d,despachos103:[e]},d,rol,'a')
 expect(()=>validar103({...d,despachos103:[e]},d,'admin','otro')).toThrow()
 expect(despacho103({...d,plant89:[]},op).disponibles).toBe(0)
 expect(despacho103(d,{...op,closed:null}).disponibles).toBe(0)
 expect(despacho103(d,{...op,bom87:null}).disponibles).toBe(0)
 expect(read90({...d,finanzas99:[{}],costs88:[{}]},false)).not.toHaveProperty('finanzas99')
})

test('V10.3 · separa las áreas del lote y respeta el mínimo terminado',()=>{
 const mixta={...op,lines:[{mid:'m'},{mid:'t'}]}
 const base={...d,mats:[...d.mats,{id:'t',tipo:'tubo'}]}
 expect(despacho103(base,mixta).disponibles).toBe(0)
 const plan=d.plant89.map(x=>({...x,station:'Armado melamina'}))
 const metal=d.plant89.map(x=>({...x,id:'metal'+x.id,task:'metalt',station:'Armado metal',worker:'Eva',units:3}))
 expect(despacho103({...base,plant89:plan.concat(metal)},mixta).disponibles).toBe(3)
})
test('V10.3 · anulación solo administrativa y registro inmutable',()=>{
 const p={...d,despachos103:[e]}
 const anula={id:'b',op:'op',anula:'d',motivo:'Corrección',by:'a',at:e.at}
 for(const rol of ['almacen','editor','consulta','planta'])
  expect(()=>validar103({...p,despachos103:[e,anula]},p,rol,'a')).toThrow()
 expect(()=>validar103({...p,despachos103:[{...e,cantidad:3}]},p,'admin','a')).toThrow()
 expect(()=>validar103({...p,despachos103:[e,anula,{...anula,id:'c'}]},p,'admin','a')).toThrow()
})
