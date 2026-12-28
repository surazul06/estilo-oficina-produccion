import {test,expect} from 'bun:test'
import {createClient} from '@libsql/client'
import {readFileSync} from 'node:fs'
import {instalar} from './install93'
import {instalar94} from './install94'
import {instalar95,almacen95,comprobar95} from './release95'
import {state} from './service.mjs'
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/almacen-v8-preview',V81_TURSO_URL:'libsql://eo-v81-pruebas-surazul06.aws-sa-east-1.turso.io',V81_TURSO_TOKEN:'simulado'}
const user={id:'operador',role:'admin'}
const base={mats:[{id:'m',tipo:'melamina',nombre:'Blanca',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{cantidad:9,actualizadoEn:'2026-12-21'}]}],orders:[],tools:[],docs:[],pieces:[],imports:[],moves:[],cutLog:[],pendingLengths:[],sample:false}
async function origen(){
 const c=createClient({url:':memory:'})
 await c.execute(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
 await c.execute({sql:'INSERT INTO eo_v81 VALUES(1,1,?,?,?)',args:[JSON.stringify(base),'admin','hoy']})
 await instalar(env,c)
 return c
}
test('V9.5 · aislamiento, dos sesiones, recuperación y detección de alteraciones',async()=>{
 const c=await origen()
 try{
 await instalar94(env,c)
 await expect(instalar95({...env,VERCEL_ENV:'production'},c)).rejects.toMatchObject({status:403})
 await instalar95(env,c)
 const tablas=(await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name GLOB 'rc95_*'")).rows
 expect(tablas).toHaveLength(31)
 for(const t of tablas)for(const fk of (await c.execute('PRAGMA foreign_key_list('+t.name+')')).rows)expect(fk.table.startsWith('rc95_')).toBe(true)
 const db=almacen95(c),a=await state(db,user,'GET'),b=structuredClone(a)
 a.data.mats[0].stock[0].cantidad=5
 b.data.mats[0].stock[0].cantidad=7
 const r=await Promise.allSettled([state(db,user,'PUT',a),state(almacen95(c),{...user,id:'otro'},'PUT',b)])
 expect(r.filter(x=>x.status==='fulfilled')).toHaveLength(1)
 expect(r.find(x=>x.status==='rejected')?.reason.status).toBe(409)
 await instalar95(env,c)
 const row=await state(db,user,'GET')
 expect(row.rev).toBe(2)
 expect((await c.execute('select cantidad from rc95_stock')).rows[0].cantidad).toBe(row.data.mats[0].stock[0].cantidad)
 expect((await c.execute('select cantidad from eo94_stock')).rows[0].cantidad).toBe(9)
 expect((await comprobar95(c,1)).revision).toBe(1)
 expect((await comprobar95(c)).copias).toBe(2)
 await c.execute("UPDATE eo95_backup SET payload='{}' WHERE revision=2")
 await expect(comprobar95(c)).rejects.toMatchObject({status:422})
 }finally{c.close()}
})
test('V9.5 · permisos de planta, consulta, almacén y administración',async()=>{
 const c=await origen()
 try{
 await instalar94(env,c);await instalar95(env,c)
 const db=almacen95(c),a=await state(db,user,'GET')
 const users=['planta','consulta','almacen'].map(id=>({id,role:'editor'}))
 a.data.scopes90=users.map(x=>({id:x.id,area:x.id}))
 await state(db,user,'PUT',a,false,users)
 for(const u of users){
  const b=await state(db,u,'GET')
  expect(b.data.costs88).toBeUndefined()
  b.data.mats[0].stock[0].cantidad=3
  if(u.id==='almacen')expect((await state(db,u,'PUT',b)).rev).toBe(3)
  else await expect(state(db,u,'PUT',b)).rejects.toMatchObject({status:403})
 }
 }finally{c.close()}
})

import {cruces95} from '../web/cruces95'
test('V9.5 · el kardex explica el saldo por variante y detecta saltos',()=>{
 const d={...base,moves:[{mid:'m',before:4,after:9},{mid:'m',before:null,after:4}]}
 expect(cruces95(d)).toHaveLength(0)
 d.moves[0].before=7
 expect(cruces95(d)).toHaveLength(1)
 d.moves[0].after=8
 expect(cruces95(d)).toHaveLength(2)
})
