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
