import {test,expect} from 'bun:test'
import {memoria106} from './ensayo106'
import {revision108,permisos108} from './control108'
import {piloto} from './pilot93'
import {createHash} from 'node:crypto'
import {branch} from './service.mjs'
const key='a'.repeat(64),hash=createHash('sha256').update(key).digest('hex')
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:branch,V81_TURSO_URL:'libsql://eo-v81-pruebas-surazul06.aws-sa-east-1.turso.io',V81_TURSO_TOKEN:'simulado',V81_USERS:JSON.stringify([{id:'equipo',role:'editor',hash}])}
test('V10.8 aplica la suspensión vigente al verificar la sesión',async()=>{
 const c=await memoria106()
 try{
  await c.execute('CREATE TABLE eo110_control(id INTEGER PRIMARY KEY,base TEXT)')
  await c.execute({sql:'INSERT INTO eo110_control VALUES(1,?)',args:[JSON.stringify({disabled91:['equipo']})]})
  await expect(piloto(env,c,key,null,{unificada:true,action:'entrar'})).rejects.toMatchObject({status:403})
 }finally{c.close()}
})
test('V10.8 detecta cuentas sin vínculo y adjuntos incompletos sin exponer datos privados',async()=>{
 const c=await memoria106()
 try{
  await c.execute("INSERT INTO usuario(id,nombre,correo,rol,creado_en,actualizado_en) VALUES ('a','Privado','privado@example.com','admin',1,1)")
  for(const [i,size] of [5,9].entries())await c.execute({sql:"INSERT INTO archivo(id,tipo,clave,nombre_original,tamano_bytes,creado_en) VALUES(?, 'application/pdf', ?, 'privado.pdf', ?,1)",args:['a'+i,crypto.randomUUID()+'.pdf',size]})
  const res=await revision108({batch(q,m){expect(m).toBe('read');expect(q.every(x=>/^SELECT /.test(x)&&!/password|token|session/i.test(x))).toBe(true);return c.batch(q,m)}},async()=>Buffer.from('%PDF-'))
  expect(res).toMatchObject({usuarios:1,sinCuenta:1,archivos:2,verificados:1,inconsistentes:1})
  expect(JSON.stringify(res)).not.toContain('privado')
  expect(permisos108().find(r=>r.rol==='almacen')?.acciones).toContain('recepcion.registrar')
  expect(permisos108().find(r=>r.rol==='compras')?.acciones).not.toContain('recepcion.registrar')
 }finally{c.close()}
})

import {serve,storeId} from './service.mjs'
test('V10.8 limita la descarga a adjuntos vinculados y respeta bajas de cuentas',async()=>{
 const file=crypto.randomUUID(),config={...env,V81_BLOB_TOKEN:'vercel_blob_rw_'+storeId.slice(6)+'_mock'}
 const datos={products87:[{versions:[{pdf:file}]}],disabled91:[] as string[]}
 const db=async()=>({leer94:async()=>({revision:1,payload:JSON.stringify(datos)})})
 let lecturas=0
 const descargar=id=>serve(config,{op:'file',key,method:'GET',file:id},db,{get:async()=>{lecturas++;return {stream:'contenido',blob:{contentType:'application/pdf'}}}})
 await expect(descargar(crypto.randomUUID())).rejects.toMatchObject({status:404})
 expect((await descargar(file)).binary).toBe('contenido')
 datos.disabled91.push('equipo')
 await expect(descargar(file)).rejects.toMatchObject({status:403})
 expect(lecturas).toBe(1)
})
