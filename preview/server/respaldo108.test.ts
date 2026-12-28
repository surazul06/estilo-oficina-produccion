import {test,expect} from 'bun:test'
import {Database} from 'bun:sqlite'
import {mkdtempSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {migraciones} from './runtime92'
import {copiar108} from './respaldo108'
test('V10.8 prepara una copia local íntegra, rechaza adjuntos faltantes y no reemplaza el destino',()=>{
 const dir=mkdtempSync(join(tmpdir(),'eo108-')),base=join(dir,'origen.db'),destino=join(dir,'copia')
 try{
  const db=new Database(base,{create:true})
  for(const paso of migraciones())db.exec(paso)
  const k=crypto.randomUUID()+'.pdf'
  db.run("INSERT INTO archivo(id,tipo,clave,nombre_original,tamano_bytes,creado_en) VALUES('a','application/pdf',?,'ejemplo.pdf',5,1)",[k])
  db.close()
  expect(()=>copiar108(base,dir,destino)).toThrow()
  expect(existsSync(destino)).toBe(false)
  writeFileSync(join(dir,k),'%PDF-')
  if(process.env.VERCEL){
   expect(()=>copiar108(base,dir,destino)).toThrow()
   expect(existsSync(destino)).toBe(false)
   return
  }
  expect(copiar108(base,dir,destino).archivos).toBe(1)
  expect(()=>copiar108(base,dir,destino)).toThrow()
  expect(existsSync(join(destino,'manifest.json'))).toBe(true)
 }finally{rmSync(dir,{force:true,recursive:true})}
})
