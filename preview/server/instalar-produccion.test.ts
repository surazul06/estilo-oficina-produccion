import {test,expect} from 'bun:test'
import {createClient} from '@libsql/client'
import {createHash} from 'node:crypto'
import {instalarNueva} from './instalar-produccion'
import {almacen96} from './pilot96'
import {aislar115} from './piloto100.mjs'
import {piloto} from './pilot93'
import {aplicacion112} from './equipo112'
import {allowed,settings,state} from './service.mjs'

const clave='a'.repeat(64)
const usuario={id:'paul',role:'admin',hash:createHash('sha256').update(clave).digest('hex')}
const env={VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',EO_PILOTO_PRODUCCION:'si',V81_TURSO_URL:'libsql://eo-piloto-prod.turso.io',V81_TURSO_TOKEN:'simulado',
 V81_BLOB_TOKEN:'vercel_blob_rw_NUEVO_x',V81_USERS:JSON.stringify([usuario])}

test('producción queda apagada sin el interruptor y rechaza recursos de prueba u oficiales',()=>{
 expect(allowed(env)).toBe(true)
 expect(settings(env)).toMatchObject({sql:true,files:true})
 expect(allowed({...env,EO_PILOTO_PRODUCCION:undefined})).toBe(false)
 expect(allowed({...env,VERCEL_GIT_COMMIT_REF:'otra'})).toBe(false)
 expect(settings({...env,V81_TURSO_URL:'libsql://eo-v81-pruebas-surazul06.aws-sa-east-1.turso.io'}).sql).toBe(false)
 expect(settings({...env,TURSO_DATABASE_URL:env.V81_TURSO_URL}).sql).toBe(false)
 expect(settings({...env,V81_BLOB_TOKEN:'vercel_blob_rw_tB5Z9lsU5wPY3IFg_x'}).files).toBe(false)
 expect(settings({...env,BLOB_READ_WRITE_TOKEN:env.V81_BLOB_TOKEN}).files).toBe(false)
})

test('una base nueva queda lista para entrar, guardar el primer material y releerlo',async()=>{
 const c=createClient({url:':memory:'})
 try{
  expect(await instalarNueva(c)).toBe('creada')
  expect(await instalarNueva(c)).toBe('existente')
  const sesion=await piloto(env,c,clave,undefined,{action:'entrar',unificada:true})
  const activa=await piloto(env,c,null,sesion.token,{action:'verificar',unificada:true})
  expect(activa).toMatchObject({id:'paul',area:'admin'})
  const db=almacen96(aislar115(c))
  const inicial=await state(db,usuario,'GET',null,false,[usuario])
  expect(inicial.data.mats).toEqual([])
  const data={...inicial.data,sample:false,mats:[{id:'m1',tipo:'melamina',nombre:'Blanca',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{color:null,cantidad:4,actualizadoEn:new Date().toISOString()}]}]}
  await state(db,usuario,'PUT',{rev:inicial.rev,data},false,[usuario])
  const app=aplicacion112(c,activa,[usuario])
  const r=await app.request('/api/equipo/inventario')
  expect(r.status).toBe(200)
  expect((await r.json()).mats).toMatchObject([{nombre:'Blanca',stock:[{cantidad:4}]}])
 }finally{c.close()}
})

test('no instala sobre una base que ya tiene tablas',async()=>{
 const c=createClient({url:':memory:'})
 try{
  await c.execute('CREATE TABLE material(id TEXT)')
  await expect(instalarNueva(c)).rejects.toThrow('no está vacía')
 }finally{c.close()}
})

test('la rama de ensayo usa recursos propios, nunca los de prueba ni los oficiales',()=>{
 const ensayo={...env,VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'claude/project-thread-vlyev2',EO_PILOTO_PRODUCCION:undefined}
 expect(allowed(ensayo)).toBe(true)
 expect(settings(ensayo)).toMatchObject({sql:true,files:true})
 expect(settings({...ensayo,V81_TURSO_URL:'libsql://eo-v81-pruebas-surazul06.aws-sa-east-1.turso.io'}).sql).toBe(false)
 expect(settings({...ensayo,TURSO_DATABASE_URL:ensayo.V81_TURSO_URL}).sql).toBe(false)
 expect(settings({...ensayo,V81_TURSO_URL:undefined,V81_TURSO_TOKEN:undefined}).sql).toBe(false)
})

test('se acepta el token con el nombre que pone Vercel, sin reemplazar uno ya puesto',async()=>{
 const {normalizar}=await import('./entorno.mjs')
 expect(normalizar({V81_BLOB_READ_WRITE_TOKEN:'nuevo'}).V81_BLOB_TOKEN).toBe('nuevo')
 expect(normalizar({V81_BLOB_TOKEN:'propio',V81_BLOB_READ_WRITE_TOKEN:'nuevo'}).V81_BLOB_TOKEN).toBe('propio')
})
