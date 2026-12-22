import {test,expect} from 'bun:test'
import {createClient} from '@libsql/client'
import {readFileSync} from 'node:fs'
import {instalar} from './install93'
import {instalar94} from './install94'
import {almacen94} from './unified94'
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
test('V9.4 · migración idempotente, operación atómica y lectura desde otra sesión',async()=>{
 const c=await origen()
 try{
 await expect(instalar94({...env,VERCEL_ENV:'production'},c)).rejects.toMatchObject({status:403})
 await instalar94(env,c)
 const db=almacen94(c)
 const a=await state(db,user,'GET')
 expect(a.data.mats).toEqual(base.mats)
 a.data.tools.push({id:'h',count:4,name:'Llave'})
 a.data.pieces.push({id:'p',mid:'m',l:500,w:200,n:1})
 const input={rev:a.rev,data:a.data}
 await state(db,user,'PUT',input)
 await expect(state(db,user,'PUT',input)).rejects.toMatchObject({status:409})
 await instalar94(env,c)
 const b=await state(almacen94(c),user,'GET')
 expect(b.data.tools).toEqual(a.data.tools)
 expect(b.data.pieces).toEqual(a.data.pieces)
 expect((await c.execute('SELECT payload FROM eo_v81')).rows[0].payload).toBe(JSON.stringify(base))
 expect((await c.execute('SELECT count(*) n FROM eo94_herramientas')).rows[0].n).toBe(1)
 }finally{c.close()}
})
test('V9.4 · recoge ajustes del piloto sin sobrescribir la fuente anterior',async()=>{
 const c=await origen()
 try{
 await c.batch(["UPDATE stock SET cantidad=6","UPDATE eo93_control SET revision=1","INSERT INTO eo93_historial VALUES(1,'admin','stock','m','2026-12-21')"])
 await instalar94(env,c)
 const a=await state(almacen94(c),user,'GET')
 expect(a.data.mats[0].stock[0].cantidad).toBe(6)
 expect((await c.execute('SELECT payload FROM eo_v81')).rows[0].payload).toBe(JSON.stringify(base))
 }finally{c.close()}
})
test('V9.4 · una diferencia requiere conteo coincidente y administración',async()=>{
 const c=await origen()
 try{
 await c.batch(["UPDATE stock SET cantidad=6","UPDATE eo_v81 SET revision=2","INSERT INTO eo93_historial VALUES(1,'admin','stock','m','2026-12-21')"])
 await instalar94(env,c)
 const db=almacen94(c),a=await state(db,user,'GET')
 expect(a.data.review94[0].piloto).toBe(6)
 a.data.resolved94={0:{qty:6,by:user.id}}
 await expect(state(db,user,'PUT',a)).rejects.toMatchObject({status:422})
 a.data.resolved94[0].qty=9
 await expect(state(db,{id:'e',role:'editor'},'PUT',a)).rejects.toMatchObject({status:403})
 await state(db,user,'PUT',a)
 expect((await state(db,user,'GET')).data.resolved94[0].qty).toBe(9)
 }finally{c.close()}
})
