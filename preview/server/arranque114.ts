// Solo en el volumen cifrado del corte. Nunca abre el origen para escritura.
import {join,isAbsolute} from 'node:path'
import {mkdtempSync,lstatSync,rmSync,readFileSync,realpathSync} from 'node:fs'
import {createClient} from '@libsql/client'
import {drizzle} from 'drizzle-orm/libsql/web'
import * as schema from '../../src/db/schema'
import {crearAppProduccion} from '../../src/produccion'
import {crearApp} from '../../src/api/app'
import {almacenBlob} from '../../src/api/archivos'
import {crearUsuarioInvitado,crearAuth,resolverUsuarioDeAuth} from '../../src/api/auth'
import {preparar115,montar115} from './nativa115'
import {revision108} from './control108'
import {restaurar110} from './restaurar110'
function exigir(ok){if(!ok)throw Error('Ensayo de arranque detenido')}
export async function arranque114(copia,volumen){
 exigir(!process.env.VERCEL&&[copia,volumen].every(p=>isAbsolute(p)&&lstatSync(p).isDirectory()&&realpathSync(p)===p))
 exigir(volumen!==copia&&!volumen.startsWith(copia+'/'))
 const dir=mkdtempSync(join(volumen,'eo114-'))
 const leer=async k=>readFileSync(join(copia,'archivos',k))
 const io={guardar:async k=>'https://ensayo.private.blob.vercel-storage.com/'+k,leer}
 const config={baseURL:'https://ensayo.example.com',secret:crypto.randomUUID()+crypto.randomUUID()}
 const env={BETTER_AUTH_URL:config.baseURL,BETTER_AUTH_SECRET:config.secret,ACCESO_ABIERTO:'false',BLOB_PRIVATE_READ_WRITE_TOKEN:'ensayo-sin-red'}
 async function restaurada(nombre){
  const ruta=join(dir,nombre)
  await restaurar110(copia,ruta,io)
  return createClient({url:'file:'+join(ruta,'base.sqlite')})
 }
 async function validar(c){
  exigir((await c.execute("SELECT (SELECT count(*) FROM session)+(SELECT count(*) FROM verification) AS n")).rows[0].n===0)
  const r=await revision108(c,leer)
  exigir(r.archivos===r.verificados&&!r.inconsistentes&&!r.noLeidos)
  return r
 }
 let c
 try{
  c=await restaurada('ensayo')
  const inicio=await validar(c),db=drizzle(c,{schema}) as any
  const app=crearAppProduccion(env,{db}),base=config.baseURL+'/api/'
  montar115(app,c)
  exigir((await app.request(base+'materiales')).status===401)
  const correo=crypto.randomUUID()+'@example.com',clave=crypto.randomUUID()
  await crearUsuarioInvitado(db,{nombre:'Ensayo',correo,clave,rol:'admin'},config)
  const login=await app.request(base+'auth/sign-in/email',{method:'POST',headers:{origin:config.baseURL,'content-type':'application/json'},body:JSON.stringify({email:correo,password:clave})})
  const cookie=login.headers.get('set-cookie')?.split(';')[0]
  exigir(login.ok&&cookie)
  const headers={cookie}
  exigir((await (await app.request(base+'yo',{headers})).json()).rol==='admin')
  const mats=await app.request(base+'materiales',{headers})
  exigir(mats.ok&&(await mats.json()).length===(await c.execute('SELECT count(*) AS n FROM material')).rows[0].n)
  // La ficha efímera no modifica los materiales recuperados y debe desaparecer en el retorno.
  const post=async(ruta,body,method='POST')=>app.request(base+ruta,{method,headers:{cookie,origin:config.baseURL,'content-type':'application/json'},body:JSON.stringify(body)})
  const ficha={nombre:'Ensayo '+crypto.randomUUID(),tipo:'tablero',espesorMm:18,unidadCompra:'plancha',unidadConsumo:'m2',factorConversion:5.246}
  const alta=await post('materiales',ficha)
  exigir(alta.ok)
  const id=(await alta.json()).id
  exigir((await post('materiales/'+id+'/stock',{cantidad:2,color:'Blanco'},'PUT')).ok)
  await preparar115(c,{sample:false,mats:[{...ficha,id,tipo:'melamina',stock:[{color:'Blanco',cantidad:2,actualizadoEn:new Date().toISOString()}]}],orders:[],tools:[],moves:[],pieces:[],imports:[]})
  exigir((await app.request(base+'equipo/estado')).status===401)
  const foto=await (await app.request(base+'equipo/estado',{headers})).json()
  exigir(foto.extensiones===15&&foto.data.mats.some(m=>m.id===id&&m.stock[0].cantidad===2))
  const ajuste={id,rev:foto.rev,cantidad:4,color:'Blanco'}
  exigir((await post('equipo/saldo',ajuste,'PUT')).ok)
  exigir((await post('equipo/saldo',ajuste,'PUT')).status===409)
  const listado=await (await app.request(base+'materiales',{headers})).json()
  exigir(listado.find(m=>m.id===id)?.stock[0].cantidad===4)
  const auth=crearAuth(db,config)
  const almacen=almacenBlob(db,{privado:true,token:'ensayo-sin-red',leerPrivado:async k=>new Response(readFileSync(join(dir,'ensayo','archivos',k))).body})
  const local=crearApp({db,almacen,autenticacion:auth,resolverUsuario:resolverUsuarioDeAuth(auth),config:{accesoAbierto:false,diasStockVigente:30,liberacionActiva:false}})
  let privados=0
  for(const f of (await c.execute('SELECT id,clave FROM archivo')).rows){
   const url=base+'archivos/'+encodeURIComponent(String(f.id))+'/url'
   exigir((await app.request(url)).status===401)
   const r=await app.request(url,{headers})
   exigir(r.ok&&(await r.json()).url==='/api/archivos/blob/privado/'+f.clave)
   const ruta=base+'archivos/blob/privado/'+f.clave
   exigir((await local.request(ruta)).status===401)
   const bytes=await local.request(ruta,{headers})
   exigir(bytes.ok&&bytes.headers.get('cache-control')?.includes('no-store')&&Buffer.from(await bytes.arrayBuffer()).equals(await leer(f.clave)))
   privados++
  }
  c.close()
  c=await restaurada('retorno')
  const vuelta=await validar(c)
  exigir(JSON.stringify(inicio)===JSON.stringify(vuelta))
  const limpia=crearAppProduccion(env,{db:drizzle(c,{schema}) as any})
  exigir((await limpia.request(base+'yo',{headers})).status===401)
  exigir(!(await c.execute({sql:'SELECT id FROM material WHERE id=?',args:[id]})).rows.length)
  return {retorno:true,integracion:true,archivos:inicio.archivos,privados,usuarios:inicio.usuarios,sinCuenta:inicio.sinCuenta,duplicados:inicio.duplicados,incompletos:inicio.incompletos,rolesDesconocidos:inicio.desconocidos,sinVinculo:inicio.archivos-inicio.vinculados,produccionAutorizada:false}
 }finally{c?.close();rmSync(dir,{recursive:true,force:true})}
}
if(import.meta.main){
 try{console.log(await arranque114(process.argv[2],process.argv[3]))}
 catch{console.error('No se pudo verificar el corte. Revisar respaldo, adjuntos y volumen cifrado.');process.exitCode=1}
}
