import {Readable} from 'node:stream'
const rutas=new Map(Object.entries({
 '/api/equipo/estado':'state','/api/equipo/revision':'head','/api/equipo/verificar':'puente112',
 '/api/yo':'yo','/api/materiales':'materiales','/api/modelos':'modelos','/api/pedidos':'pedidos','/api/proyectos':'proyectos','/api/salud':'salud'
}))
const permitidas=new Set('state head puente112 yo materiales modelos pedidos proyectos status sesion94 file images copia96 ensayo106 validacion105 piloto100 control95 rc92 activity members me salud'.split(' '))
const ramas=['codex/v10-8-candidata','codex/v10-2-integracion']
export function canal112(origen,env,solicitar=fetch,ahora=Date.now){
 if(!/^https:\/\/estilo-oficina-produccion-[a-z0-9]{9}-jimenezcardenas27-5861\.vercel\.app$/.test(origen))throw Error('Revisar despliegue de ensayo')
 return async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  const terminar=status=>{res.statusCode=status;return res.end('{}')}
  let etapa='entrada',visitaHTTP=0,emitida=false
  const fallo=(codigo=0)=>{
   res.statusCode=503
   res.setHeader('Content-Type','application/json')
   return res.end(JSON.stringify({ok:false,etapa,visitaHTTP,emitida,codigo}))
  }
  try{
   const h=req.headers,method=req.method
   if(env.VERCEL_ENV!=='preview'||!ramas.includes(env.VERCEL_GIT_COMMIT_REF)||!['GET','PUT','POST'].includes(method)||h['sec-fetch-site']==='cross-site')return terminar(403)
   if(h.origin&&h.origin!=='https://'+h.host)return terminar(403)
   const u=new URL(req.url,'https://localhost'),q=u.searchParams
   const op=rutas.get(u.pathname)||(u.pathname==='/api'?q.get('op'):null)
   if(!permitidas.has(op)||q.getAll('op').length>1||q.has('op')&&q.get('op')!==op)return terminar(403)
   let destino=origen+(op==='salud'?'/api/salud':'/api?op='+op)
   if(op==='file'){
    const id=q.get('id')
    if(!/^[a-f0-9-]{36}$/.test(id||''))return terminar(400)
    destino+='&id='+id
   }
   const headers={},sesion=h.cookie?.split(/; */).find(x=>x.startsWith('__Host-eo112='))
   if(sesion)headers.cookie=sesion
   if(h['x-eo-actor'])headers['x-eo-actor']=h['x-eo-actor']
   if(op==='sesion94'&&method==='PUT'&&h['x-eo-key'])headers['x-eo-key']=h['x-eo-key']
   let body
   if(method!=='GET'){
    headers['content-type']=h['content-type']||'application/json'
    body=req.body
    if(body==null){
     const partes=[]
     let n=0
     for await(const parte of req){n+=parte.length;if(n>4000000)return terminar(413);partes.push(parte)}
     body=Buffer.concat(partes)
    }else if(typeof body==='string'&&op==='file')body=Buffer.from(body,'base64')
    else if(!Buffer.isBuffer(body)&&typeof body!=='string')body=JSON.stringify(body)
    if(Buffer.byteLength(body)>4000000)return terminar(413)
   }
   const permiso=env.EO112_PREVIEW_SHARE
   if(permiso){
    if(ahora()>=1798553132000)return terminar(503)
    // El permiso se procesa una vez por petición, sin sesión de usuario y sin seguir redirecciones.
    etapa='permiso'
    const visita=await solicitar(origen+'/api/salud?_vercel_share='+encodeURIComponent(permiso),{
     method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000)
    })
    visitaHTTP=visita.status
    const cookies=(visita.headers.getSetCookie?.()??[]).map(v=>v.split(';')[0]).filter(v=>/^_{1,2}vercel[_-]/i.test(v))
    emitida=cookies.length>0
    await visita.body?.cancel()
    if(cookies.length)headers.cookie=[sesion,...cookies].filter(Boolean).join('; ')
    else if(visita.ok)destino+=(destino.includes('?')?'&':'?')+'_vercel_share='+encodeURIComponent(permiso)
    else return fallo()
   }
   etapa='equipo'
   const r=await solicitar(destino,{method,headers,body,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(op==='copia96'?110000:50000)})
   const tipo=r.headers.get('content-type')||''
   if(r.status>=300&&r.status<400||!tipo.startsWith('application/json')&&!(op==='file'&&method==='GET'&&r.ok))return fallo(r.status)
   etapa='respuesta'
   const cookie=r.headers.getSetCookie().find(v=>v.startsWith('__Host-eo112='))
   if(op==='sesion94'&&cookie?.startsWith('__Host-eo112=')&&r.ok)res.setHeader('set-cookie',cookie)
   if(r.headers.get('x-eo-api'))res.setHeader('X-EO-API',r.headers.get('x-eo-api'))
   res.setHeader('Content-Type',tipo)
   res.statusCode=r.status
   if(op==='file'&&method==='GET'&&r.ok){
    res.setHeader('Content-Disposition','attachment')
    return Readable.fromWeb(r.body).pipe(res)
   }
   return res.end(await r.text())
  }catch{return fallo()}
 }
}
