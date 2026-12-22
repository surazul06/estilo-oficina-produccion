import {expect,test} from 'bun:test'
import {canal112} from './gateway112.mjs'
const url='https://estilo-oficina-produccion-123abc456-jimenezcardenas27-5861.vercel.app'
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/v10-8-candidata'}
const captura=()=>({statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v},end(b){this.body=b}})
test('V11.2 solo transmite la sesión de equipo al servidor fijado, sin redireccionar',async()=>{
 let llamadas=0
 const canal=canal112(url,env,async(destino,op)=>{
  llamadas++
  expect(destino).toBe(url+'/api?op=state')
  expect(op.redirect).toBe('manual')
  expect(op.headers.cookie).toBe('__Host-eo112=prueba')
  expect(op.headers.authorization).toBeUndefined()
  expect(op.headers['x-eo-key']).toBeUndefined()
  return Response.json({rev:1},{headers:{'set-cookie':'otro=prueba'}})
 })
 const r=captura()
 await canal({url:'/api/equipo/estado',method:'GET',headers:{cookie:'otro=1; __Host-eo112=prueba',authorization:'prueba','x-eo-key':'otro'}},r)
 expect(r.statusCode).toBe(200)
 expect(JSON.parse(r.body)).toEqual({rev:1})
 expect(r.headers['set-cookie']).toBeUndefined()
 expect(llamadas).toBe(1)
})
test('V11.2 no reenvía peticiones externas, rutas desconocidas ni solicitudes de producción',async()=>{
 let llamadas=0
 const f=async()=>{llamadas++;return Response.json({})}
 for(const [entorno,ruta,headers] of [[env,'/api?op=otra',{}],[env,'/api?op=state',{'sec-fetch-site':'cross-site'}],[{...env,VERCEL_ENV:'production'},'/api?op=status',{}],[env,'/api?op=state&op=head',{}]]){
  const r=captura()
  await canal112(url,entorno,f)({method:'GET',url:ruta,headers},r)
  expect(r.statusCode).toBe(403)
 }
 expect(llamadas).toBe(0)
 expect(()=>canal112('https://example.org',env,f)).toThrow()
})
test('el enlace temporal solo se usa en servidor y nunca se devuelve en el navegador',async()=>{
 const r=captura(),secret='1234'.repeat(8)
 let n=0
 const fn=canal112(url,{...env,EO112_PREVIEW_SHARE:secret},async(dest,op)=>{
  n++
  if(n===1){
   expect(dest).toBe(url+'/?_vercel_share='+secret)
   expect(op.headers?.cookie).toBeUndefined()
   expect(op.redirect).toBe('manual')
   return new Response(null,{status:307,headers:{'set-cookie':'_vercel_jwt=simulado; Path=/; HttpOnly; Secure',location:url+'/'}})
  }
  if(n===2){expect(dest).toBe(url+'/');return Response.json({ok:true})}
  expect(dest).toBe(url+'/api?op=state')
  expect(op.headers.cookie).toBe('__Host-eo112=sesion; _vercel_jwt=simulado')
  return Response.json({rev:5},{headers:{'set-cookie':'_vercel_jwt=simulado'}})
 },()=>1797948332228)
 await fn({method:'GET',url:'/api/equipo/estado',headers:{cookie:'__Host-eo112=sesion'}},r)
 expect(n).toBe(3)
 expect(r.statusCode).toBe(200)
 expect(JSON.stringify(r)).not.toContain(secret)
 expect(JSON.stringify(r)).not.toContain('simulado')
})
test('una respuesta HTML de protección no se publica como API ni como un error sin contexto',async()=>{
 const fn=canal112(url,{...env,EO112_PREVIEW_SHARE:'simulado'},async()=>new Response('acceso',{status:200,headers:{'content-type':'text/html'}}),()=>1797948332228)
 const r=captura()
 await fn({method:'GET',url:'/api/salud',headers:{}},r)
 expect(r.statusCode).toBe(503)
 expect(JSON.parse(r.body).ok).toBe(false)
 expect(r.body).not.toContain('acceso')
})
test('se completa la visita de solo lectura en el mismo despliegue antes de usar el permiso',async()=>{
 let n=0
 const fn=canal112(url,{...env,EO112_PREVIEW_SHARE:'simulado'},async(dest,op)=>{
  n++
  expect(dest.startsWith(url+'/')).toBe(true)
  if(n===1)return new Response(null,{status:302,headers:{'set-cookie':'_vercel_auth=simulado; Path=/; Secure',location:'/'}})
  if(n===2)return new Response(null,{status:302,headers:{'set-cookie':'_vercel_app=equipo; Path=/; Secure',location:'/'}})
  expect(op.headers.cookie).toContain('_vercel_app=equipo')
  return Response.json({ok:true})
 },()=>1797948332228)
 const r=captura()
 await fn({url:'/api/salud',method:'GET',headers:{}},r)
 expect(r.statusCode).toBe(200)
 expect(n).toBe(4)
})
test('un cambio de dominio detiene el intercambio antes de transmitir datos',async()=>{
 let n=0
 const fn=canal112(url,{...env,EO112_PREVIEW_SHARE:'simulado'},async()=>{
  n++
  return new Response(null,{status:302,headers:{location:'https://example.org/'}})
 },()=>1797948332228)
 const r=captura()
 await fn({url:'/api/equipo/estado',method:'GET',headers:{cookie:'__Host-eo112=prueba'}},r)
 expect(r.statusCode).toBe(503)
 expect(n).toBe(1)
})
