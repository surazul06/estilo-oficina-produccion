import {piloto,estado93} from './pilot93.ts'
import {allowed,settings} from './service.mjs'
import {ejecutar92} from './runtime92.ts'
import {serve} from './service.mjs'
import {createClient} from '@libsql/client/web'
import {get,put,list} from '@vercel/blob'
import {Readable} from 'node:stream'
const e=process.env
let client
const database=()=>client??=createClient({url:e.V81_TURSO_URL,authToken:e.V81_TURSO_TOKEN})
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Type','application/json')
 try{
 const url=new URL(req.url,'https://localhost')
 const op=url.searchParams.get('op')
 if(!op||!['GET','PUT','POST'].includes(req.method)||req.headers['sec-fetch-site']==='cross-site')return res.writeHead(403).end('{}')
 const mime=req.headers['content-type']?.split(';')[0]
 let body=req.body
 if(req.method!=='GET'){
 if(body==null){const parts=[];let n=0;for await(const part of req){n+=part.length;if(n>4000000)return res.writeHead(413).end('{}');parts.push(part)}body=Buffer.concat(parts)}
 if(op==='file'&&typeof body==='string')body=Buffer.from(body,'base64')
 if(op!=='file'&&(typeof body==='string'||Buffer.isBuffer(body)))body=JSON.parse(body.toString())
 }
 if(op==='rc93'){
  if(!allowed(e)||!settings(e).sql||req.method!=='PUT'||!req.headers['x-eo-key'])return res.writeHead(403).end('{}')
  const cookie='__Host-eo93'
  const token=req.headers.cookie?.split(/; */).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)
  const r=await piloto(e,database(),req.headers['x-eo-key'],token,body)
  if(body.action==='entrar'||body.action==='salir'){
   const value=body.action==='entrar'?r.token:''
   res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(value?28800:0))
   delete r.token
  }
  return res.end(JSON.stringify(r))
 }
 const result=await serve(e,{key:req.headers['x-eo-key'],method:req.method,op,body,mime,file:url.searchParams.get('id')},database,{get,put,list},fetch,ejecutar92)
 if(result.binary){
 res.setHeader('Content-Type',result.type)
 res.setHeader('Content-Disposition','attachment')
 return Readable.fromWeb(result.binary).pipe(res)
 }
 if(op==='status'){
  const prueba=await diagnostico()
  result.rc92=prueba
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
