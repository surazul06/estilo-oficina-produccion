import {expect,test} from 'bun:test'
import {createHash} from 'node:crypto'
import {retorno114} from './retorno114'
import {createClient} from '@libsql/client'
import {registrar113,cifrar113} from './cierre113'
import {respaldar96} from './backup96'
const payload=JSON.stringify({sample:false,mats:[{id:'uno',tipo:'melamina',nombre:'Blanco',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{cantidad:2,actualizadoEn:'2026-12-21'}]}],orders:[],tools:[],moves:[],pieces:[],pendingLengths:[],imports:[],cutLog:[]})
test('V11.4 exige una copia recuperable del corte exacto y rechaza índices inconsistentes',async()=>{
 const c=createClient({url:':memory:'}),m=new Map()
 const io=cifrar113({read:async p=>m.get(p),write:async(p,b)=>m.set(p,b)},createHash('sha256').update(crypto.randomUUID()).digest('hex'))
 try{
  const b=await respaldar96(io,payload,2)
  await registrar113(c,b,114)
  const row={revision:2,payload}
  expect(await retorno114(c,io,row)).toEqual({revision:2,adjuntos:0,restaurado:true})
  await expect(retorno114(c,io,{...row,revision:3})).rejects.toThrow()
  await expect(retorno114(c,io,{...row,payload:payload+' '})).rejects.toThrow()
  await c.execute('UPDATE eo114_respaldo_privado SET archivos=1')
  await expect(retorno114(c,io,row)).rejects.toThrow()
 }finally{c.close()}
})
