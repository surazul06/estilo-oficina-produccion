import {expect,test} from 'bun:test'
import {memoria106,ensayar106} from './ensayo106'
const piloto={mats:[{id:'piloto',tipo:'melamina',nombre:'Blanco',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{cantidad:9,actualizadoEn:'2026-12-21'}]}],orders:[],tools:[],docs:[],pieces:[],imports:[],moves:[],cutLog:[],pendingLengths:[],sample:false}
test('V10.6 · lectura única, exclusión de credenciales y reversión sobre copia con datos',async()=>{
 const c=await memoria106()
 try{
  await c.execute("INSERT INTO usuario(id,nombre,correo,rol,creado_en,actualizado_en) VALUES ('a','Privado','privado@example.com','admin',1,1)")
  await c.execute("INSERT INTO material(id,nombre,tipo,unidad_compra,unidad_consumo,factor_conversion,merma) VALUES ('origen','Tubo largo','tubo','m','m',1,0)")
  let llamadas=0
  const fuente={batch:async(q,m)=>{
   llamadas++
   expect(m).toBe('read')
   for(const s of q){
    expect(s).toMatch(/^SELECT /)
    expect(s).not.toMatch(/\b(account|session|verification|password|token)\b/i)
   }
   return c.batch(q,m)
  }}
  const r=await ensayar106(fuente,piloto,3)
  expect(llamadas).toBe(1)
  expect(r.origen).toMatchObject({material:1,usuario:1})
  expect(r).toMatchObject({altas:1,saldos:1,revision:3,conflictos:0,reversion:true})
  expect(JSON.stringify(r)).not.toContain('privado')
  expect((await c.execute('SELECT * FROM material')).rows.length).toBe(1)
  await c.execute("UPDATE material SET nombre='Blanco',tipo='tablero',unidad_compra='plancha',unidad_consumo='plancha'")
  await c.execute("INSERT INTO stock(id,material_id,cantidad,actualizado_en) VALUES ('s','origen',4,1)")
  const colision=await ensayar106(fuente,piloto,4)
  expect(colision.revisar[0].material).toBe('Blanco')
  expect(colision.revisar[0].campos.length).toBeGreaterThan(0)
  expect(colision).toMatchObject({altas:0,saldos:0,conflictos:1,reversion:true})
  expect((await c.execute('SELECT cantidad FROM stock')).rows[0].cantidad).toBe(4)
 }finally{c.close()}
})

import {serve,branch} from './service.mjs'
import {createHash} from 'node:crypto'
test('Solo administración puede consultar los totales del ensayo',async()=>{
 const key='a'.repeat(64),hash=createHash('sha256').update(key).digest('hex')
 const db=async()=>({leer94:async()=>({payload:'{}'}),execute:async()=>({rows:[{resumen:'{"revision":1}'}]})})
 const llamada=(role,method)=>serve({VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:branch,V81_TURSO_URL:'libsql://eo-v81-pruebas-surazul06.aws-sa-east-1.turso.io',V81_TURSO_TOKEN:'simulado',V81_USERS:JSON.stringify([{id:'usuario',role,hash}])},{op:'ensayo106',method,key},db)
 for(const role of ['editor','consulta'])await expect(llamada(role,'GET')).rejects.toMatchObject({status:403})
 await expect(llamada('admin','PUT')).rejects.toMatchObject({status:403})
 expect(await llamada('admin','GET')).toEqual({ensayo:{revision:1}})
})
