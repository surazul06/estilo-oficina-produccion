import {test,expect} from 'bun:test'
import {Database} from 'bun:sqlite'
import {mkdtempSync,writeFileSync,rmSync,existsSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {migraciones} from './runtime92'
import {copiar108} from './respaldo108'
import {restaurar110} from './restaurar110'
test('V11.0 restaura en otro destino, valida bytes y no altera el original',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'eo110-')),base=join(dir,'export.db'),copia=join(dir,'copia'),destino=join(dir,'ensayo')
 try{
  const db=new Database(base,{create:true})
  for(const paso of migraciones())db.exec(paso)
  const k=crypto.randomUUID()+'.pdf'
  db.run("INSERT INTO archivo(id,tipo,clave,nombre_original,tamano_bytes,creado_en,url) VALUES('a','application/pdf',?,'ejemplo.pdf',6,1,'anterior')",[k])
  db.close()
  if(process.env.VERCEL){await expect(restaurar110(copia,destino,null)).rejects.toThrow();return}
  writeFileSync(join(dir,k),'%PDF-A')
  copiar108(base,dir,copia)
  const url='https://abc.private.blob.vercel-storage.com/'+k
  const io={guardar:async()=>url,leer:async()=>Buffer.from('%PDF-B')}
  await expect(restaurar110(copia,destino,io)).rejects.toThrow()
  expect(existsSync(destino)).toBe(false)
  io.leer=async()=>Buffer.from('%PDF-A')
  expect(await restaurar110(copia,destino,io)).toMatchObject({archivos:1,integridad:true})
  const nuevo=new Database(join(destino,'base.sqlite'),{readonly:true})
  expect(nuevo.query('SELECT url FROM archivo').get().url).toBe(url)
  nuevo.close()
  expect(readFileSync(join(copia,'base.sqlite'))).toEqual(readFileSync(base))
  await expect(restaurar110(copia,destino,io)).rejects.toThrow()
  writeFileSync(join(copia,'archivos',k),'%PDF-B')
  await expect(restaurar110(copia,join(dir,'otro'),io)).rejects.toThrow()
 }finally{rmSync(dir,{force:true,recursive:true})}
})
