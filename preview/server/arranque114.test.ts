import {test,expect} from 'bun:test'
import {Database} from 'bun:sqlite'
import {mkdtempSync,writeFileSync,rmSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {migraciones} from './runtime92'
import {copiar108} from './respaldo108'
import {arranque114} from './arranque114'
test('V11.4 arranca una restauración, verifica descargas privadas y vuelve a la copia limpia',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'eo114-')),base=join(dir,'original.db'),copia=join(dir,'copia')
 try{
  const db=new Database(base,{create:true})
  for(const paso of migraciones())db.exec(paso)
  for(let i=0;i<3;i++){
   const k=crypto.randomUUID()+'.pdf'
   db.run("INSERT INTO archivo(id,tipo,clave,nombre_original,tamano_bytes,creado_en,url) VALUES(?,'application/pdf',?,'ensayo.pdf',6,1,'anterior')",[crypto.randomUUID(),k])
   writeFileSync(join(dir,k),'%PDF-A')
  }
  db.close()
  if(process.env.VERCEL){await expect(arranque114(copia,dir)).rejects.toThrow();return}
  copiar108(base,dir,copia)
  const antes=readdirSync(dir)
  await expect(arranque114(copia,copia)).rejects.toThrow()
  expect(await arranque114(copia,dir)).toMatchObject({retorno:true,integracion:true,archivos:3,privados:3,usuarios:0,produccionAutorizada:false})
  expect(readdirSync(dir)).toEqual(antes)
  writeFileSync(join(copia,'archivos',readdirSync(join(copia,'archivos'))[0]),'%PDF-B')
  await expect(arranque114(copia,dir)).rejects.toThrow()
  expect(readdirSync(dir)).toEqual(antes)
 }finally{rmSync(dir,{recursive:true,force:true})}
},30000)
