import {test,expect} from 'bun:test'
import {ensayo116} from './lectura116'
import {memoria106} from './ensayo106'
test('V11.6 · origen limitado a una lectura, sin filtrar datos ni aceptar un Excel distinto',async()=>{
 const db=await memoria106()
 try{
  await db.execute("INSERT INTO material(id,nombre,tipo,unidad_compra,unidad_consumo,factor_conversion) VALUES ('privado','confidencial','otro','m','m',1)")
  let n=0
  const r=await ensayo116({batch:(q,m)=>{
   n++
   expect(m).toBe('read')
   expect(q.length).toBe(27)
   expect(q.slice(0,2)).toEqual(['SELECT id,rol FROM usuario','SELECT id FROM archivo'])
   expect(q.every(s=>/^SELECT /.test(s)&&!/(;|password|token|session|account|verification)/i.test(s))).toBe(true)
   return db.batch(q,m)
  }})
  expect(n).toBe(1)
  expect(r).toMatchObject({excel:false,reversion:true,circuito:true,origen:{material:1}})
  expect(JSON.stringify(r)).not.toMatch(/privado|confidencial/)
 }finally{db.close()}
})

import {unidad116} from './lectura116'
test('V11.6 · conserva la grafía de galón sin alterar conversiones ni confundir pares',()=>{
 expect(unidad116('galón','galon')).toBe('galón')
 expect(unidad116('unidad','par')).toBe('par')
 expect(unidad116('m','mm')).toBe('mm')
})
