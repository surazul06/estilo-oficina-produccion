import {test,expect} from 'bun:test'
import {createClient} from '@libsql/client'
import {readFileSync} from 'node:fs'
import {randomBytes,createHash} from 'node:crypto'
import {instalar} from './install93'
import {piloto} from './pilot93'
const datos={mats:[{id:'m',tipo:'melamina',nombre:'Blanca',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{cantidad:9,actualizadoEn:'2026-12-21'}]}],orders:[],tools:[],sample:false}
const keys=['admin','editor','consulta'].map(role=>({role,id:role,key:randomBytes(32).toString('hex')}))
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/almacen-v8-preview',V81_TURSO_URL:'libsql://eo-v81-pruebas-surazul06.aws-sa-east-1.turso.io',V81_TURSO_TOKEN:'simulado',V81_USERS:JSON.stringify(keys.map(({key,id,role})=>({id,role,hash:createHash('sha256').update(key).digest('hex')})))}
async function origen(){
 const c=createClient({url:':memory:'})
 await c.execute(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
 await c.execute({sql:'INSERT INTO eo_v81 VALUES(1,1,?,?,?)',args:[JSON.stringify(datos),'admin','hoy']})
 return c
}
test('V9.3 · la instalación no toca producción ni tablas preexistentes',async()=>{
 const c=await origen()
 try{
 await expect(instalar({...env,VERCEL_ENV:'production'},c)).rejects.toMatchObject({status:403})
 await c.execute('create table usuario(id text)')
 await expect(instalar(env,c)).rejects.toMatchObject({status:409})
 expect((await c.execute("SELECT name FROM sqlite_master WHERE name='material'")).rows).toHaveLength(0)
 }finally{c.close()}
})
test('V9.3 · sesión individual, concurrencia, stock, recepción y conservación del origen',async()=>{
 const c=await origen()
 try{
 await instalar(env,c)
 const call=(i,token,action,body={})=>piloto(env,c,keys[i].key,token,{action,...body})
 const a=await call(0,'','entrar'),v=await call(2,'','entrar')
 await expect(call(1,a.token,'leer')).rejects.toMatchObject({status:401})
 const stock={id:'m',rev:0,datos:{color:null,cantidad:6}}
 await expect(call(2,v.token,'stock',stock)).rejects.toMatchObject({status:403})
 await call(0,a.token,'stock',stock)
 await expect(call(0,a.token,'stock',stock)).rejects.toMatchObject({status:409})
 await instalar(env,c)
 const aplicar=(action,rev,datos,id?)=>call(0,a.token,action,{rev,datos,id})
 const pedido=await aplicar('pedido',1,{lineas:[{materialId:'m',cantidad:2}]})
 const detalle=await call(0,a.token,'detalle',{id:pedido.id})
 const compra=await aplicar('compra',2,{cantidad:2,proveedor:{nombre:'Piloto'},precioUnitario:30,incluyeIgv:true},detalle.lineas[0].id)
 await aplicar('recibir',3,{cantidad:2},compra.id)
 const estado=await call(0,a.token,'leer')
 expect(estado.materiales[0].stock[0].cantidad).toBe(8)
 expect(estado.rev).toBe(4)
 expect(estado.historial).toHaveLength(4)
 expect((await c.execute('select payload from eo_v81')).rows[0].payload).toBe(JSON.stringify(datos))
 await call(0,a.token,'salir')
 await expect(call(0,a.token,'leer')).rejects.toMatchObject({status:401})
 }finally{c.close()}
})
test('V9.3 · restricciones de área, sesión suspendida y operación inválida sin cambios',async()=>{
 const c=await origen()
 try{
 await instalar(env,c)
 const call=(token,action,body={})=>piloto(env,c,keys[1].key,token,{action,...body})
 const {token}=await call('','entrar')
 await expect(call(token,'compra',{id:'l',datos:{},rev:0})).rejects.toMatchObject({status:403})
 await expect(call(token,'stock',{id:'m',rev:0,datos:{color:null,cantidad:1.5}})).rejects.toMatchObject({status:400})
 expect((await call(token,'leer')).rev).toBe(0)
 await c.execute({sql:'UPDATE eo_v81 SET payload=?',args:[JSON.stringify({...datos,disabled91:['editor']})]})
 await expect(call(token,'leer')).rejects.toMatchObject({status:403})
 }finally{c.close()}
})
