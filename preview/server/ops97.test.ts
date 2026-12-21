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
import {instalar96,almacen96} from './pilot96'
import {aislar97,validar97,paso97} from './ops97.mjs'
test('V9.7 · responsables por área, suspensión y permisos',()=>{
 const usuarios=[user,{id:'p',role:'editor'}]
 const prev={production86:[{id:'o'}],scopes90:[{id:'p',area:'planta'}]}
 const d={...prev,asignaciones97:[{op:'o',area:'planta',id:'p'}]}
 expect(()=>validar97(d,prev,user,usuarios)).not.toThrow()
 expect(()=>validar97(d,prev,usuarios[1],usuarios)).toThrow()
 expect(()=>validar97({...d,disabled91:['p']},prev,user,usuarios)).toThrow()
 expect(()=>validar97({...d,asignaciones97:[{op:'o',area:'compras',id:'p'}]},prev,user,usuarios)).toThrow()
 expect(()=>validar97({...d,asignaciones97:d.asignaciones97.concat(d.asignaciones97)},prev,user,usuarios)).toThrow()
})
test('V9.7 · prioriza bloqueo, recepción, reserva y cierre',()=>{
 const j={turns:[],o:{id:'o'}}
 expect(paso97(j,[]).area).toBe('almacen')
 expect(paso97({...j,o:{closed:true}},[]).area).toBe('planificacion')
 expect(paso97(j,[{estado:'Por recibir'}]).titulo).toBe('Recibir materiales')
 expect(paso97({...j,turns:[{state:'Bloqueada'}]},[{estado:'Por aprobar'}]).area).toBe('planta')
 expect(paso97({...j,done:true,o:{closed:true}},[]).area).toBe(null)
})
test('V9.7 · los cambios conservan la candidata anterior',async()=>{
 const c=await origen()
 try{
 await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
 const cli=aislar97(c);await instalar96(env,cli)
 const lotes=[];const batch=cli.batch;cli.batch=(qs,modo)=>{lotes.push(qs);return batch(qs,modo)}
 const db=almacen96(cli),a=await state(db,user,'GET')
 a.data.tools.push({id:'h',name:'Llave',count:1})
 await state(db,user,'PUT',a)
 expect(lotes.flat().includes('DELETE FROM ext96_movimiento')).toBe(false)
 expect(lotes.flat().includes('DELETE FROM ext96_herramienta')).toBe(true)
 expect((await instalar96(env,cli)).revision).toBe(2)
 expect((await state(almacen96(c),user,'GET')).rev).toBe(1)
 }finally{c.close()}
})
import {aislar98} from './ops97.mjs'
test('V9.8 · conserva V9.7 al sincronizar el nuevo piloto',async()=>{
 const c=await origen()
 try{
 await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
 await instalar96(env,aislar97(c))
 const cli=aislar98(c);await instalar96(env,cli)
 const db=almacen96(cli),a=await state(db,user,'GET')
 a.data.tools.push({id:'x',name:'Llave',count:1})
 await state(db,user,'PUT',a)
 expect((await instalar96(env,cli)).revision).toBe(2)
 expect((await state(almacen96(aislar97(c)),user,'GET')).rev).toBe(1)
 }finally{c.close()}
})
import {aislar99} from './ops97.mjs'
test('V9.9 · ventas sincronizadas sin alterar V9.8 ni exponerlas a consulta',async()=>{
 const c=await origen()
 try{
 await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
 await instalar96(env,aislar97(c));await instalar96(env,aislar98(c))
 const cli=aislar99(c);await instalar96(env,cli)
 const db=almacen96(cli),a=await state(db,user,'GET')
 a.data.projects94=[{id:'p',nombre:'Proyecto',cliente:'Cliente',codigoOp:'P-1'}]
 a.data.finanzas99=[{clave:'p:p',venta:1000,presupuesto:700,otros:0,at:new Date().toISOString(),by:user.id}]
 await state(db,user,'PUT',a)
 expect((await instalar96(env,cli)).revision).toBe(2)
 expect((await state(db,{id:'x',role:'consulta'},'GET')).data.finanzas99).toBeUndefined()
 expect((await state(db,user,'GET')).data.finanzas99[0].venta).toBe(1000)
 expect((await state(almacen96(aislar98(c)),user,'GET')).rev).toBe(1)
 }finally{c.close()}
})
