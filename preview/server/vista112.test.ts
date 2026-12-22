import {expect,test} from 'bun:test'
import {vista112} from './vista112.mjs'
test('V11.2 las ramas de revisión funcionan sin conexión ni redirección',()=>{
 const canal=vista112('https://estilo-oficina-produccion-123abc456-jimenezcardenas27-5861.vercel.app',{VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/v10-8-candidata'})
 for(const [url,method,status] of [['/api?op=status','GET',200],['/api/salud','GET',200],['/api/equipo/estado','GET',401],['/api?op=sesion94','PUT',403]]){
  const r={statusCode:0,setHeader(k,v){expect(k.toLowerCase()).not.toBe('location')},end(s){if(status===200)expect(JSON.parse(s)).toMatchObject({modo:'local',sql:false,users:false})}}
  canal({url,method},r)
  expect(r.statusCode).toBe(status)
 }
})
test('V11.2 no permite levantar la vista auxiliar en producción',()=>{
 expect(()=>vista112('https://estilo-oficina-produccion-123abc456-jimenezcardenas27-5861.vercel.app',{VERCEL_ENV:'production'})).toThrow()
})
