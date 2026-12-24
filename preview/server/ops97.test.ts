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
import {aislar100,registrar100,resumen100} from './piloto100.mjs'
test('V10 · dos revisores sobre la misma versión, trazabilidad privada, corte e independencia',async()=>{
 const c=await origen()
 try{
 await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
 for(const fn of [aislar97,aislar98,aislar99,aislar100])await instalar96(env,fn(c))
 const db=almacen96(aislar100(c)),lector={role:'consulta',id:'x'}
 const b={rev:1,area:'almacen',estado:'conforme',nota:'Conteo revisado'}
 await expect(registrar100(db,lector,b)).rejects.toMatchObject({status:403})
 await expect(registrar100(db,user,{...b,area:'finanzas'})).rejects.toMatchObject({status:422})
 const rs=await Promise.allSettled([registrar100(db,user,b),registrar100(db,user,{...b,area:'planta'})])
 expect(rs.filter(r=>r.status==='fulfilled')).toHaveLength(1)
 expect(rs.find(r=>r.status==='rejected')?.reason.status).toBe(409)
 const a=await state(db,user,'GET')
 expect(a.rev).toBe(2)
 expect(a.data.piloto100[0].by).toBe(user.id)
 expect((await state(db,lector,'GET')).data.piloto100).toBeUndefined()
 await expect(state(db,user,'PUT',{...a,data:{...a.data,piloto100:[]}})).rejects.toMatchObject({status:403})
 const r=await registrar100(db,user,{...b,rev:2,area:'movil',estado:'observado'})
 expect(r.corte).toBe(1)
 const next=await state(db,user,'GET')
 next.data.mats[0].nombre='Revisado'
 await state(db,user,'PUT',next)
 const fresh=await state(db,user,'GET')
 expect(resumen100(fresh.data,fresh.rev).corte).toBe(4)
 expect((await instalar96(env,aislar100(c))).revision).toBe(4)
 expect((await state(almacen96(aislar99(c)),user,'GET')).rev).toBe(1)
 }finally{c.close()}
})
import {aislar101} from './piloto100.mjs'
test('V10.1 · conserva el acta previa sin escribir sobre V10.0',async()=>{
 const c=await origen()
 try{
 await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
 for(const fn of [aislar97,aislar98,aislar99,aislar100])await instalar96(env,fn(c))
 const anterior=almacen96(aislar100(c)),actual=almacen96(aislar101(c))
 const b={rev:1,area:'movil',estado:'observado',nota:'Revisión inicial'}
 await registrar100(anterior,user,b)
 await instalar96(env,aislar101(c))
 await registrar100(actual,user,{...b,rev:2,nota:'Revisión V10.1'})
 expect((await state(anterior,user,'GET')).data.piloto100.length).toBe(1)
 expect((await state(actual,user,'GET')).data.piloto100.length).toBe(2)
 }finally{c.close()}
})

import {aislar102} from './piloto100.mjs'
test('V10.2 · conserva el corte de V10.1 y no lo sobrescribe al reinstalar',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101])await instalar96(env,fn(c))
  const anterior=almacen96(aislar101(c)),actual=almacen96(aislar102(c))
  await registrar100(anterior,user,{rev:1,area:'movil',estado:'observado',nota:'Primera revisión'})
  await instalar96(env,aislar102(c))
  expect((await actual.leer94()).payload).toEqual((await anterior.leer94()).payload)
  await registrar100(actual,user,{rev:2,area:'movil',estado:'observado',nota:'Segunda revisión'})
  expect((await instalar96(env,aislar102(c))).revision).toBe(3)
  expect((await anterior.leer94()).revision).toBe(2)
 }finally{c.close()}
})

import {aislar103} from './piloto100.mjs'
test('V10.3 · el corte nuevo conserva las operaciones anteriores sin compartir escrituras',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103])await instalar96(env,fn(c))
  const anterior=almacen96(aislar102(c)),actual=almacen96(aislar103(c))
  expect((await actual.leer94()).payload).toEqual((await anterior.leer94()).payload)
  await registrar100(actual,user,{rev:1,area:'movil',estado:'observado',nota:'Corte de prueba'})
  expect((await instalar96(env,aislar103(c))).revision).toBe(2)
  expect((await anterior.leer94()).revision).toBe(1)
 }finally{c.close()}
})

test('V10.3 · las restricciones de puesto se comprueban al guardar en el servidor',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  const db=almacen96(c)
  const usuarios=['planta','almacen','consulta','suspendido'].map(id=>({id,role:'editor'}))
  const a=await state(db,user,'GET')
  a.data.scopes90=usuarios.slice(0,3).map(u=>({id:u.id,area:u.id}))
  a.data.disabled91=['suspendido']
  await state(db,user,'PUT',a,false,usuarios)
  await expect(state(db,usuarios[3],'GET')).rejects.toMatchObject({status:403})
  for(const u of usuarios.slice(0,3)){
   const doc=await state(db,u,'GET')
   expect(doc.area).toBe(u.id)
   doc.data.tools.push({id:'llave',name:'Llave',count:2})
   if(u.id==='almacen')expect((await state(db,u,'PUT',doc,false,usuarios)).rev).toBe(3)
   else await expect(state(db,u,'PUT',doc,false,usuarios)).rejects.toMatchObject({status:403})
  }
 }finally{c.close()}
})

import {aislar104} from './piloto100.mjs'
import {restaurar96} from './restore96'
test('V10.4 · orden anterior, conteo confirmado, concurrencia y retorno aislado',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103])await instalar96(env,fn(c))
  const anterior=almacen96(aislar103(c))
  const doc=await state(anterior,user,'GET')
  doc.data.production86=[{id:'op',code:'M-104',project:'Ejemplo',product:'Mesa',lines:[{mid:'m',qty:1,unit:'plancha'}]}]
  await state(anterior,user,'PUT',doc)
  const corte=await anterior.leer94()
  const cli=aislar104(c)
  expect((await instalar96(env,cli)).auditoria.sinLote).toEqual(['M-104'])
  const actual=almacen96(cli)
  expect((await actual.leer94()).payload).toBe(corte.payload)
  const edicion=await state(actual,user,'GET')
  const lote={cantidad:6,by:user.id,at:new Date().toISOString()}
  edicion.data.production86[0].lote104=lote
  await state(actual,user,'PUT',edicion)
  await expect(state(actual,user,'PUT',edicion)).rejects.toMatchObject({status:409})
  expect((await c.execute('SELECT cantidad FROM rc104_item_proyecto')).rows[0].cantidad).toBe(6)
  const recarga=await state(actual,user,'GET')
  recarga.data.production86[0].lote104.cantidad=7
  await expect(state(actual,user,'PUT',recarga)).rejects.toMatchObject({status:409})
  const f=new Map(),io={write:async(k,v)=>{f.set(k,v)},read:async k=>f.get(k)}
  const copia=await actual.copia96(io)
  const recuperada=await restaurar96(io,copia)
  expect(recuperada.revision).toBe(3)
  expect(recuperada.auditoria.sinLote).toHaveLength(0)
  expect((await anterior.leer94()).payload).toBe(corte.payload)
  expect((await instalar96(env,cli)).revision).toBe(3)
  await c.execute('UPDATE rc104_item_proyecto SET cantidad=1')
  await expect(actual.control95()).rejects.toMatchObject({status:422})
 }finally{c.close()}
})

import {aislar105} from './piloto100.mjs'
import {plan105,registro105} from './validacion105'
test('V10.5 · conteo confirmado, réplica sin saldo supuesto, devolución al corte anterior',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103,aislar104])await instalar96(env,fn(c))
  const anterior=almacen96(aislar104(c)),a=await state(anterior,user,'GET')
  a.data.tools.push({id:'t',name:'Llave',review:true,count:5})
  await state(anterior,user,'PUT',a)
  const cli=aislar105(c)
  await instalar96(env,cli)
  const db=almacen96(cli),b=await state(db,user,'GET')
  const unidades=async()=> (await c.execute('SELECT cantidad FROM ext105_herramienta')).rows[0].cantidad
  expect(await unidades()).toBeNull()
  b.data.confirmed={t:0}
  await state(db,user,'PUT',b)
  expect(await unidades()).toBe(0)
  expect((await db.control95()).auditoria.excel.herramientas).toBe(0)
  expect((await state(anterior,user,'GET')).data.confirmed).toBeUndefined()
  const ev={id:'operario',role:'editor'},users=[user,ev]
  await registro105(db,ev,{rev:3,estado:'conforme',nota:'Validé la recepción',dispositivo:'celular'},users)
  await expect(registro105(db,ev,{rev:3,nota:'Duplicado'},users)).rejects.toMatchObject({status:409})
  await expect(registro105(db,ev,{rev:4,usuario:ev.id,destino:'admin',nota:'Cambio de perfil'},users)).rejects.toMatchObject({status:403})
  await registro105(db,user,{rev:4,usuario:ev.id,destino:'almacen',nota:'Verificado por administración'},users)
  const doc=await state(db,user,'GET')
  const plan=plan105(doc.data,users,resumen100(doc.data,doc.rev).corte)
  expect(plan.find(x=>x.id===ev.id)).toMatchObject({destino:'almacen',estado:'conforme',perfil:'editor'})
  expect((await state(db,ev,'GET')).data.piloto100).toBeUndefined()
  expect((await state(db,ev,'GET')).area).toBe('editor')
  expect(plan105(doc.data,users,9).find(x=>x.id===ev.id)?.estado).toBe('pendiente')
 }finally{c.close()}
})

test('V10.5 · el plan no incluye secretos ni reactiva suspendidos',()=>{
 const usuarios=[{id:'ana',role:'editor',hash:'privado'},{id:'luis',role:'consulta',hash:'privado'}]
 const d={scopes90:[{id:'ana',area:'planta'}],disabled91:['luis'],piloto100:[
  {version:'10.5',by:'ana',perfil:'almacen',corte:6,estado:'conforme',area:'prueba105'},
  {version:'10.5',by:'admin',perfil:'consulta',corte:6,area:'destino105',usuario:'luis',destino:'compras'}
 ]}
 const resultado=plan105(d,usuarios,6)
 expect(resultado[0]).toMatchObject({perfil:'planta',destino:null,estado:'pendiente'})
 expect(resultado[1]).toMatchObject({activo:false,destino:'excluir',estado:'suspendido'})
 expect(JSON.stringify(resultado)).not.toContain('privado')
})

import {aislar106} from './piloto100.mjs'
test('V10.6 conserva el corte del piloto y no altera V10.5',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103,aislar104,aislar105,aislar106])await instalar96(env,fn(c))
  const previo=almacen96(aislar105(c)),actual=almacen96(aislar106(c))
  const inicio=await previo.leer94()
  expect((await actual.leer94()).payload).toEqual(inicio.payload)
  await registrar100(actual,user,{rev:1,area:'movil',estado:'observado',nota:'Prueba de corte'})
  expect((await previo.leer94()).revision).toBe(1)
  expect((await actual.leer94()).revision).toBe(2)
 }finally{c.close()}
})

import {aislar107} from './piloto100.mjs'
test('V10.7 conserva el corte del piloto y no altera V10.6',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103,aislar104,aislar105,aislar106,aislar107])await instalar96(env,fn(c))
  const previo=almacen96(aislar106(c)),actual=almacen96(aislar107(c))
  const inicio=await previo.leer94()
  expect((await actual.leer94()).payload).toEqual(inicio.payload)
  await registrar100(actual,user,{rev:1,area:'movil',estado:'observado',nota:'Prueba de corte'})
  expect((await previo.leer94()).revision).toBe(1)
  expect((await actual.leer94()).revision).toBe(2)
 }finally{c.close()}
})

import {aislar108} from './piloto100.mjs'
test('V10.8 conserva el corte del piloto y no altera V10.7',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103,aislar104,aislar105,aislar106,aislar107,aislar108])await instalar96(env,fn(c))
  const previo=almacen96(aislar107(c)),actual=almacen96(aislar108(c))
  const inicio=await previo.leer94()
  expect((await actual.leer94()).payload).toEqual(inicio.payload)
  await registrar100(actual,user,{rev:1,area:'movil',estado:'observado',nota:'Prueba de corte'})
  expect((await previo.leer94()).revision).toBe(1)
  expect((await actual.leer94()).revision).toBe(2)
 }finally{c.close()}
})

import {aislar109} from './piloto100.mjs'
test('V10.9 conserva el corte del piloto y no altera V10.8',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103,aislar104,aislar105,aislar106,aislar107,aislar108,aislar109])await instalar96(env,fn(c))
  const previo=almacen96(aislar108(c)),actual=almacen96(aislar109(c))
  const inicio=await previo.leer94()
  expect((await actual.leer94()).payload).toEqual(inicio.payload)
  await registrar100(actual,user,{rev:1,area:'movil',estado:'observado',nota:'Prueba de corte'})
  expect((await previo.leer94()).revision).toBe(1)
  expect((await actual.leer94()).revision).toBe(2)
 }finally{c.close()}
})
import {aislar110} from './piloto100.mjs'
import {puente110} from './puente110'
test('V11.0 consulta tablas persistentes después de reabrir y rechaza diferencias y sesiones inválidas',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103,aislar104,aislar105,aislar106,aislar107,aislar108,aislar109,aislar110])await instalar96(env,fn(c))
  const db=almacen96(aislar110(c)),a=await state(db,user,'GET')
  a.data.tools.push({id:'t',name:'Llave',count:2})
  await state(db,user,'PUT',a)
  const leer=()=>puente110(c,{rol:'almacen',id:user.id})
  await expect(puente110(c,null)).rejects.toMatchObject({status:403})
  expect(await leer()).toMatchObject({revision:2,conteos:{materiales:1,herramientas:1},stock:true,compras:false})
  expect((await almacen96(aislar109(c)).leer94()).revision).toBe(1)
  await c.execute('UPDATE ext110_herramienta SET cantidad=3')
  await expect(leer()).rejects.toMatchObject({status:409})
  await c.execute('UPDATE ext110_herramienta SET cantidad=2')
  await c.execute("UPDATE rc110_material SET nombre='Otro'")
  await expect(leer()).rejects.toMatchObject({status:409})
 }finally{c.close()}
},15000)

import {aislar111} from './piloto100.mjs'
import {puente111} from './puente110'
test('V11.1 guarda y relee la nueva revisión sin cambiar V11.0',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103,aislar104,aislar105,aislar106,aislar107,aislar108,aislar109,aislar110,aislar111])await instalar96(env,fn(c))
  const actual=almacen96(aislar111(c)),anterior=almacen96(aislar110(c))
  const previo=await anterior.leer94()
  await registrar100(actual,user,{rev:1,area:'movil',estado:'observado',nota:'Ensayo aislado'})
  expect((await puente111(c,{rol:'admin',id:user.id})).revision).toBe(2)
  expect(await anterior.leer94()).toEqual(previo)
 }finally{c.close()}
},20000)

import {aislar112,aislar113,aislar114,aislar115} from './piloto100.mjs'
import {aplicacion112} from './equipo112'
test('V11.5 comparte sesión, saldos y operaciones avanzadas sin tocar V11.4',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  for(const fn of [aislar97,aislar98,aislar99,aislar100,aislar101,aislar102,aislar103,aislar104,aislar105,aislar106,aislar107,aislar108,aislar109,aislar110,aislar111,aislar112,aislar113,aislar114,aislar115])await instalar96(env,fn(c))
  const previo=almacen96(aislar114(c)),antes=await previo.leer94()
  const ident={id:user.id,rol:'admin',area:'admin'}
  const users=[user,{id:'lector',role:'consulta'}]
  const abrir=(sesion=ident)=>aplicacion112(c,sesion,users)
  const url='/api/equipo/estado'
  const put=(app,d)=>app.request(url,{method:'PUT',body:JSON.stringify(d),headers:{'content-type':'application/json'}})
  expect((await abrir(null).request(url)).status).toBe(401)
  const app=abrir(),d=await (await app.request(url)).json()
  expect(d.rev).toBe(1)
  d.data.tools.push({id:'e',name:'Escuadra',count:1})
  d.data.mats[0].stock[0].cantidad=11
  expect((await put(abrir({id:'lector',rol:'visor',area:'consulta'}),d)).status).toBe(403)
  expect((await put(abrir({...ident,rol:'planta'}),d)).status).toBe(403)
  expect((await put(app,d)).status).toBe(200)
  expect((await put(app,d)).status).toBe(409)
  const nuevo=abrir()
  expect((await (await nuevo.request('/api/materiales')).json())[0].stock[0].cantidad).toBe(11)
  expect((await (await nuevo.request(url)).json()).data.tools[0].name).toBe('Escuadra')
  expect(await (await nuevo.request('/api/equipo/verificar')).json()).toMatchObject({revision:2,extensiones:15})
  const cambiar=(rev,cantidad)=>nuevo.request('/api/equipo/saldo',{method:'PUT',body:JSON.stringify({rev,id:'m',cantidad}),headers:{'content-type':'application/json'}})
  expect((await cambiar(2,1.5)).status).toBe(422)
  expect((await cambiar(2,6)).status).toBe(200)
  expect((await cambiar(2,9)).status).toBe(409)
  expect((await (await abrir().request('/api/materiales')).json())[0].stock[0].cantidad).toBe(6)
  expect((await (await abrir().request(url)).json()).data.moves[0].by).toBe(user.id)
  expect(await previo.leer94()).toEqual(antes)
 }finally{c.close()}
},25000)
