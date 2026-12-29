import {normalizar} from './entorno.mjs'
import {cifrar113,registrar113} from './cierre113'
import {restaurar96} from './restore96'
import {aplicacion112,rutas112} from './equipo112'
import {aplicacionDiseno116,atender116,sincronizar116,cabeceras116} from './diseno116'
import {drizzle} from 'drizzle-orm/libsql/web'
import * as esquema from '../../src/db/schema'
import {aislar115} from './piloto100.mjs'
import {privado96} from './backup96.ts'
import {almacen96} from './pilot96.ts'
import {piloto,estado93} from './pilot93.ts'
import {allowed,settings} from './service.mjs'
import {ejecutar92} from './runtime92.ts'
import {serve} from './service.mjs'
import {createClient} from '@libsql/client/web'
import {get,put,list} from '@vercel/blob'
import {Readable} from 'node:stream'
const e=normalizar(process.env)
let client
let copiado116=-1
const database=()=>client??=createClient({url:e.V81_TURSO_URL,authToken:e.V81_TURSO_TOKEN})
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Type','application/json')
 try{
 const url=new URL(req.url,'https://localhost')
 const ruta=Object.keys(rutas112).find(k=>'/api/'+rutas112[k]===url.pathname)
 // Los enlaces de descarga de las pantallas oficiales (listado de corte, lista de compras) apuntan a /api/proyectos/...
 const alias116=req.method==='GET'&&/^\/api\/proyectos\/[^/]+\/(listado-corte|compras)$/.test(url.pathname)
 const diseno=alias116||url.pathname.startsWith('/api/diseno/')
 if(alias116)url.pathname='/api/diseno/'+url.pathname.slice(5)
 const op=diseno?'diseno116':ruta||url.searchParams.get('op')
 if(ruta&&url.searchParams.has('op')&&url.searchParams.get('op')!==ruta)return res.writeHead(400).end('{}')
 if(url.pathname==='/api/salud'&&req.method==='GET'&&allowed(e))return res.end(JSON.stringify({ok:true,version:'11.5',entorno:e.VERCEL_ENV}))
 if(!op||!(diseno?['GET','PUT','POST','PATCH','DELETE']:['GET','PUT','POST']).includes(req.method)||req.headers['sec-fetch-site']==='cross-site')return res.writeHead(403).end('{}')
 const mime=req.headers['content-type']?.split(';')[0]
 let body=req.body
 if(req.method!=='GET'){
 if(body==null){const parts=[];let n=0;for await(const part of req){n+=part.length;if(n>4000000)return res.writeHead(413).end('{}');parts.push(part)}body=Buffer.concat(parts)}
 if(op==='file'&&typeof body==='string')body=Buffer.from(body,'base64')
 if(op!=='file'&&(typeof body==='string'||Buffer.isBuffer(body)))body=body.length?JSON.parse(body.toString()):null
 }
 const clave=req.headers['x-eo-key']
 const cookie='__Host-eo115'
 const token=req.headers.cookie?.split(/; */).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)
 const acceso=()=>almacen96(aislar115(database()))
 let identidad,activa
 if(op!=='status'){
  if(!allowed(e)||!settings(e).sql)return res.writeHead(403).end('{}')
  if(op==='sesion94'&&req.method==='PUT'&&['entrar','salir'].includes(body?.action)){
   const user=body.action==='entrar'?await serve(e,{op:'me',method:'GET',key:clave},acceso):{ok:true}
   const s=await piloto(e,database(),clave,token,{action:body.action,unificada:true})
   const value=body.action==='entrar'?s.token:''
   res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(value?28800:0))
   return res.end(JSON.stringify(user))
  }
  if(op==='rc93')return res.writeHead(404).end('{}')
  if(!token)return res.writeHead(401).end('{}')
  activa=await piloto(e,database(),null,token,{action:'verificar',unificada:true})
  identidad=activa.id
  if(req.headers['x-eo-actor']&&req.headers['x-eo-actor']!==identidad)return res.writeHead(401).end('{}')
  if(diseno){
   if(req.method!=='GET'&&req.headers['sec-fetch-site']==='cross-site')return res.writeHead(403).end('{}')
   const dbDiseno=drizzle(database(),{schema:esquema})
   const fila=await acceso().leer94()
   if(copiado116!==Number(fila.revision)){await sincronizar116(dbDiseno,JSON.parse(fila.payload).mats);copiado116=Number(fila.revision)}
   const r=await atender116(aplicacionDiseno116(dbDiseno,{id:identidad,area:activa.area}),req.method,url,req.method==='GET'?undefined:body)
   for(const [k,v] of Object.entries(cabeceras116(r)))res.setHeader(k,v)
   res.writeHead(r.status)
   return res.end(await r.text())
  }
  if(Object.hasOwn(rutas112,op)){
   if(op==='saldo115'?req.method!=='PUT':req.method!=='GET'&&!(op==='state'&&req.method==='PUT'))return res.writeHead(405).end('{}')
   const app=aplicacion112(database(),activa,settings(e).users)
   const r=await app.request('/api/'+rutas112[op],{method:req.method,headers:{'content-type':'application/json'},body:req.method==='PUT'?JSON.stringify(body):undefined})
   res.setHeader('X-EO-API','equipo-11.5')
   res.writeHead(r.status)
   return res.end(await r.text())
  }
 }
 const result=await serve(e,{key:clave,method:req.method,op,body,mime,file:url.searchParams.get('id')},acceso,{get,put,list,privado:cifrar113(privado96(e.V81_BLOB_TOKEN,{get,put}),e.EO113_BACKUP_KEY)},fetch,ejecutar92,identidad)
 if(op==='copia96'){
  const restaurada=await restaurar96(cifrar113(privado96(e.V81_BLOB_TOKEN,{get,put}),e.EO113_BACKUP_KEY),result)
  if(restaurada.revision!==result.revision||(await acceso().leer94(true)).revision!==result.revision)return res.writeHead(409).end('{}')
  await registrar113(database(),result,115)
 }
 if(result.binary){
 res.setHeader('Content-Type',result.type)
 res.setHeader('Content-Disposition','attachment')
 return Readable.fromWeb(result.binary).pipe(res)
 }
 if(op==='status'){
  const prueba=await diagnostico()
  result.rc92=prueba
  result.rc112=result.sql&&await database().execute("SELECT 1 FROM eo115_control c JOIN eo115_backup b ON c.revision=b.revision WHERE c.id=1").then(r=>r.rows.length===1).catch(()=>false)
  result.rc113=result.rc112&&/^[a-f0-9]{64}$/.test(e.EO113_BACKUP_KEY||"")
  result.rc114=result.rc113
  result.rc115=result.rc114
  result.rc94=result.sql&&await database().execute("SELECT revision FROM eo94_control WHERE id=1").then(r=>r.rows.length===1).catch(()=>false)
  result.rc93=result.sql&&await estado93(database()).then(()=>true).catch(()=>false)
 }
 return res.end(JSON.stringify(result))
 }catch(err){const status=[400,401,403,404,409,413,422,502,503].includes(err.status)?err.status:500;res.writeHead(status).end(JSON.stringify({status}))}
}

let control
function diagnostico(){
 return control??=ejecutar92({sample:false,mats:[{id:'rc',nombre:'Prueba',tipo:'melamina',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{cantidad:2,actualizadoEn:'2026-12-21'}]}],orders:[]})
 .then(x=>({motor:x.motor,migraciones:x.migraciones,rutas:x.rutas.length,reversion:x.reversion})).catch(()=>false)
}
