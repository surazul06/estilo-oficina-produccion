import {restaurar96} from './restore96'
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
import {crearDbMemoria} from '../../src/db/cliente'
import {crearApp} from '../../src/api/app'
import {parsearCsvMateriales} from '../../src/domain/csv-materiales'
test('V9.6 · CSV y API admiten perfiles, vidrio y acrílico sin confundir tubos',async()=>{
 const db=await crearDbMemoria()
 try{
 const app=crearApp({db,almacen:{} as any,config:{accesoAbierto:false,diasStockVigente:30,liberacionActiva:false},resolverUsuario:async()=>({id:'test',rol:'almacen'})})
 for(const tipo of ['perfil','vidrio','acrilico','tubo','invalido']){
  const r=await app.request('/api/materiales',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nombre:tipo,tipo,unidadCompra:'m',unidadConsumo:'m',factorConversion:1})})
  expect(r.status===201).toBe(tipo!=='invalido')
  const csv=parsearCsvMateriales('nombre,tipo,unidadCompra,unidadConsumo,factorConversion\n'+tipo+','+tipo+',m,m,1')
  expect(csv.validos.length).toBe(tipo==='invalido'?0:1)
 }
 }finally{db.$client.close()}
})

import {instalar96,almacen96,control96} from './pilot96'
import {respaldar96} from './backup96'
test('V9.6 · migración aislada, integridad de extensiones, concurrencia y reversión',async()=>{
 const c=await origen()
 try{
 await instalar94(env,c);await instalar95(env,c)
 await expect(instalar96({...env,VERCEL_ENV:'production'},c)).rejects.toMatchObject({status:403})
 await instalar96(env,c)
 const db=almacen96(c),a=await state(db,user,'GET')
 a.data.tools.push({id:'t',name:'Llave',count:2})
 a.data.pieces.push({id:'a',mid:'m',n:1,l:800,w:400})
 const r=await Promise.allSettled(Array.from({length:6},(_,i)=>state(db,{...user,id:'u'+i},'PUT',structuredClone(a))))
 expect(r.filter(x=>x.status==='fulfilled')).toHaveLength(1)
 expect(r.filter(x=>x.status==='rejected'&&x.reason.status===409)).toHaveLength(5)
 expect((await instalar96(env,c)).revision).toBe(2)
 expect((await comprobar95(c)).revision).toBe(1)
 expect((await c.execute('SELECT cantidad FROM ext96_herramienta')).rows[0].cantidad).toBe(2)
 expect((await c.execute('PRAGMA foreign_key_check')).rows).toHaveLength(0)
 await c.execute('UPDATE ext96_herramienta SET cantidad=9')
 await expect(control96(c)).rejects.toMatchObject({status:422})
 }finally{c.close()}
})
test('V9.6 · copia privada y restauración independiente con archivos, falla si faltan bytes',async()=>{
 const id=crypto.randomUUID(),files=new Map([['v81/'+id,Buffer.from('prueba')]])
 const io={read:async k=>files.get(k),write:async(k,v)=>files.set(k,v)}
 const d=structuredClone(base);d.mats[0].archivoId=id
 const r=await respaldar96(io,JSON.stringify(d),1)
 expect(r.archivos).toBe(1)
 expect(r.recuperada).toBe(true)
 files.delete('v81/'+id)
 expect((await restaurar96(io,r)).revision).toBe(1)
 files.set(r.referencia+id,Buffer.from('dañado'))
 await expect(restaurar96(io,r)).rejects.toThrow()
 await expect(respaldar96(io,JSON.stringify(d),2)).rejects.toThrow()
})

test('V10.2 · detecta una recepción alterada aun con el mismo número de registros',async()=>{
 const c=await origen()
 try{
  await instalar94(env,c);await instalar95(env,c);await instalar96(env,c)
  const db=almacen96(c),a=await db.leer94(),d=JSON.parse(a.payload)
  const fecha='2026-12-21T15:00:00Z'
  const compra={id:'k',proveedor:'Piloto',cantidad:10,precioUnitario:20,incluyeIgv:true,fecha,
   recepciones:[{id:'r',cantidad:4,fecha},{id:'r2',cantidad:2,fecha,anulada:true}],pagos:[]}
  d.orders=[{id:'oc',creadoEn:fecha,lineas:[{id:'l',materialId:'m',cantidad:10,compras:[compra]}]}]
  await db.guardar94(d,JSON.parse(a.payload),1,'prueba',fecha)
  expect((await control96(c)).revision).toBe(2)
  await c.execute("UPDATE rc96_recepcion SET cantidad=3 WHERE id='r'")
  await expect(control96(c)).rejects.toMatchObject({status:422})
 }finally{c.close()}
})
