import {test,expect} from 'bun:test'
import {operacion111} from './operacion111'
const base={sample:false,mats:[{id:'uno',nombre:'Tablero blanco',tipo:'melamina',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{color:'Blanco',cantidad:5,actualizadoEn:'2026-12-21'}]}],orders:[],tools:[],moves:[],pieces:[],imports:[]}
test('V11.1 opera con sesiones, reinicia, verifica saldos y restaura sin tocar el origen',async()=>{
 const origen=structuredClone(base)
 const r=await operacion111(base)
 expect(base).toEqual(origen)
 expect(r).toMatchObject({integracion:{extensiones:15,saldo:7,reinicio:true},roles:9,materiales:1,saldos:1,recibido:4,pagado:120,despachado:2,reinicio:true,restaurado:true,integridad:true})
 expect(r.bloqueos).toBeGreaterThanOrEqual(5)
 expect(JSON.stringify(r)).not.toMatch(/cookie|@|token|Tablero blanco/i)
},75000)
test('V11.1 rechaza datos de muestra y saldos inválidos',async()=>{
 await expect(operacion111({...base,sample:true})).rejects.toThrow()
 const d=structuredClone(base)
 d.mats[0].stock[0].cantidad=-1
 await expect(operacion111(d)).rejects.toThrow()
})
