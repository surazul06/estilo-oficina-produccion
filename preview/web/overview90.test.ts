import {test,expect} from 'bun:test'
import {inspect} from './overview90'
test('V9 · distingue pendientes de Excel de variantes ausentes sin modificar datos',()=>{
 const d={mats:[{id:'a',nombre:'Melamina',stock:[]}],orders:[],pieces:[],tools:[{id:'x',review:true}],imports:[],pendingLengths:[{}],reservas:[{mid:'a',color:'rojo',op:'OP1'}]}
 const before=structuredClone(d)
 const r=inspect(d,'2026-12-21T15:00')
 expect(r.excel.total).toBe(2)
 expect(r.issues.map(i=>i.message)).toEqual(['Sin conteo','Reserva sin variante activa'])
 expect(r.active).toHaveLength(0)
 expect(d).toEqual(before)
})
