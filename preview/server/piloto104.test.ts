import {test,expect} from 'bun:test'
import {lotes104,informe104} from './piloto104'
import {despacho103,validar103} from './despacho103'
const o={id:'op',code:'P-1',closed:{},lines:[{mid:'m'}]}
const base={mats:[{id:'m',tipo:'tubo',stock:[]}],imports:[],production86:[o]}
const lote={cantidad:6,by:'ana',at:'2026-12-21T19:00:00Z'}
const d={...base,production86:[{...o,lote104:lote}]}
test('V10.4 · alta manual, confirmación de antiguas OP y lote fijo',()=>{
 lotes104(d,{},'almacen','ana')
 lotes104(d,base,'admin','ana')
 for(const rol of ['almacen','editor','consulta','planta'])expect(()=>lotes104(d,base,rol,'ana')).toThrow()
 expect(()=>lotes104(base,d,'admin','ana')).toThrow()
 expect(()=>lotes104(d,base,'admin','otro')).toThrow()
 for(const cantidad of [-1,0,1.2,Infinity,'3'])expect(()=>lotes104({...base,production86:[{...o,lote104:{...lote,cantidad}}]},base,'admin','ana')).toThrow()
 expect(()=>lotes104({...base,production86:[{...o,bom87:{units:6},lote104:lote}]},base,'admin','ana')).toThrow()
})
test('V10.4 · el avance de una OP manual habilita solo cantidades terminadas',()=>{
 const p={...d,plant89:[
 {id:'t',kind:'plan',date:'2026-12-21',station:'Armado',worker:'Ana',start:480,duration:60,target:6},
 {id:'s',kind:'start',task:'t'},{id:'l',kind:'log',task:'t',units:4,minutes:30,machineMinutes:0}
 ].map(e=>({...e,op:o.id,at:lote.at,by:'ana'}))}
 const evento={id:'x',op:o.id,by:'ana',at:lote.at,cantidad:4,documento:'G-4'}
 validar103({...p,despachos103:[evento]},p,'almacen','ana')
 expect(()=>validar103({...p,despachos103:[{...evento,cantidad:5}]},p,'almacen','ana')).toThrow()
 expect(despacho103({...p,despachos103:[evento]},p.production86[0]).pendientes).toBe(2)
})
test('V10.4 · sin conteo no es cero y una OP antigua no implica una unidad',()=>{
 expect(informe104(base)).toMatchObject({sinConteo:1,sinLote:['P-1'],sinFinal:[]})
 expect(informe104({...d,mats:[{...base.mats[0],stock:[{cantidad:0}]}]})).toMatchObject({sinConteo:0,sinLote:[],sinFinal:['P-1 · armado']})
})
