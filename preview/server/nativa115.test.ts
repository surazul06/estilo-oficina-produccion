import {test,expect} from 'bun:test'
import {cambio115} from './nativa115'
test('un saldo de la copia debe respetar la unidad, el color, la revisión y las piezas',()=>{
 const d={mats:[{id:'m',tipo:'melamina',unidadCompra:'plancha',stock:[{color:'Blanco',cantidad:2}]}]}
 const dato={id:'m',color:'blanco',cantidad:3,rev:2}
 expect(cambio115(d,dato,2).cantidad).toBe(3)
 expect(d.mats[0].stock[0].cantidad).toBe(2)
 for(const otro of [{cantidad:-1},{cantidad:1.5},{color:'Azul'},{rev:1},{id:'otro'},{cantidad:'4'}])expect(()=>cambio115(d,{...dato,...otro},2)).toThrow()
 d.mats[0].tipo='tubo'
 expect(()=>cambio115(d,dato,2)).toThrow()
})
