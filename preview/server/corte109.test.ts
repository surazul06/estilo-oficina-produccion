import {expect,test} from 'bun:test'
import {verificarRoles109,aislamiento109} from './corte109'
import {memoria106} from './ensayo106'
import {piloto} from './pilot93'
import {createHash} from 'node:crypto'
test('V10.9 valida los nueve roles con sesiones aisladas y las 22 acciones oficiales',async()=>{
 const r=await verificarRoles109()
 expect(r.roles).toBe(9)
 expect(r.permitidas+r.denegadas).toBe(198)
 expect(r.anonimas).toBe(22)
},30000)
test('V10.9 no acepta variables heredadas del servicio oficial',()=>{
 const e=Object.fromEntries(['TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','BETTER_AUTH_SECRET','BLOB_READ_WRITE_TOKEN'].map(k=>[k,'OFFLINE_V109']))
 expect(aislamiento109(e)).toBe(true)
 for(const k in e)expect(aislamiento109({...e,[k]:'otro'})).toBe(false)
})
test('V10.9 no requiere conservar la credencial para verificar la sesión. Revoca al salir y al cambiar de perfil',async()=>{
 const c=await memoria106()
 const key='a'.repeat(64),hash=createHash('sha256').update(key).digest('hex')
 const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/almacen-v8-preview',V81_TURSO_URL:'libsql://eo-v81-pruebas-surazul06.aws-sa-east-1.turso.io',V81_TURSO_TOKEN:'simulado',V81_USERS:JSON.stringify([{id:'uno',role:'editor',hash}])}
 try{
  await c.executeMultiple("CREATE TABLE eo115_control(id INTEGER PRIMARY KEY,base TEXT); INSERT INTO eo115_control VALUES(1,'{}');CREATE TABLE eo93_control(id INTEGER PRIMARY KEY,secret TEXT); INSERT INTO eo93_control VALUES(1,hex(randomblob(32)))")
  const entrar=async()=> (await piloto(env,c,key,null,{unificada:true,action:'entrar'})).token
  const verificar=(token,action='verificar')=>piloto(env,c,null,token,{unificada:true,action})
  const token=await entrar()
  expect(await verificar(token)).toMatchObject({rol:'almacen',id:'uno'})
  await verificar(token,'salir')
  await expect(verificar(token)).rejects.toMatchObject({status:401})
  const otro=await entrar()
  await c.execute({sql:'UPDATE eo115_control SET base=?',args:[JSON.stringify({scopes90:[{id:'uno',area:'consulta'}]})]})
  await expect(verificar(otro)).rejects.toMatchObject({status:401})
 }finally{c.close()}
})

import {puente109} from './puente109'
test('V10.9 usa la API oficial sobre el corte del piloto con el rol autenticado',async()=>{
 const d={mats:[{id:'m',nombre:'Melamina',tipo:'melamina',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[]}],orders:[],tools:[],sample:false}
 const db={leer94:async()=>({revision:1,payload:JSON.stringify(d)})}
 await expect(puente109(db,null)).rejects.toMatchObject({status:403})
 expect(await puente109(db,{id:'a',rol:'almacen'})).toMatchObject({revision:1,stock:true,compras:false,conteos:{materiales:1}})
 expect(await puente109(db,{id:'b',rol:'compras'})).toMatchObject({compras:true,avance:false})
})
