import {expect,test} from 'bun:test'
import {cifrar113,pendientes113} from './cierre113'
import {randomBytes} from 'node:crypto'
const key=()=>randomBytes(32).toString('hex')
test('el respaldo privado cifra el contenido y verifica clave, ruta y alteraciones',async()=>{
 const m=new Map(),io={read:async p=>m.get(p),write:async(p,b)=>m.set(p,b)}
 const secreto=key(),c=cifrar113(io,secreto),p='piloto96/2-'+crypto.randomUUID()+'/',a=p+'respaldo.json',b=p+crypto.randomUUID()
 const plain=Buffer.from('inventario de ensayo')
 m.set('v81/prueba',plain)
 expect(await c.read('v81/prueba')).toEqual(plain)
 await c.write(a,plain)
 expect(m.get(a).includes(plain)).toBe(false)
 expect(await cifrar113(io,secreto).read(a)).toEqual(plain)
 await expect(cifrar113(io,key()).read(a)).rejects.toThrow()
 m.set(b,m.get(a))
 await expect(c.read(b)).rejects.toThrow()
 m.get(a)[29]^=1
 await expect(c.read(a)).rejects.toThrow()
 await expect(c.write('v81/prueba',plain)).rejects.toThrow()
 expect(()=>cifrar113(io,'')).toThrow()
})
test('el control distingue el conteo pendiente, la prueba del titular y la evidencia oficial',()=>{
 const r=pendientes113({sinConteo:2,excel:{total:5}},[{activo:true,estado:'pendiente',destino:null},{activo:false}])
 expect(r).toMatchObject({sinConteo:2,excel:5,titulares:1,roles:1,produccionAutorizada:false})
 expect(pendientes113({sinConteo:0,excel:{total:0}},[]).produccionAutorizada).toBe(false)
})
import {createClient} from '@libsql/client'
import {registrar113} from './cierre113'
test('el índice privado conserva todas las referencias verificadas sin almacenar el inventario',async()=>{
 const c=createClient({url:':memory:'})
 try{
  const b={revision:2,referencia:'piloto96/2-'+crypto.randomUUID()+'/',digest:key(),archivos:7,recuperada:true}
  await registrar113(c,b)
  await expect(registrar113(c,{...b,recuperada:false})).rejects.toThrow()
  expect((await c.execute('SELECT * FROM eo113_respaldo_privado')).rows[0]).toMatchObject({revision:2,referencia:b.referencia,digest:b.digest,archivos:7})
 }finally{c.close()}
})
