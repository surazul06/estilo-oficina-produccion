// Exclusivo de una estación local con un export oficial cerrado y almacenamiento cifrado.
import {Database} from 'bun:sqlite'
import {createHash} from 'node:crypto'
import {lstatSync,readFileSync,writeFileSync,mkdirSync,existsSync,rmSync} from 'node:fs'
import {join,isAbsolute} from 'node:path'
import {contenidoCoincide,EXTENSION_POR_TIPO,TAMANO_MAXIMO} from '../../src/api/archivos'
const hash=b=>createHash('sha256').update(b).digest('hex')
function exigir(ok){if(!ok)throw Error('Exportación incompleta o archivo inválido')}
function revisar(ruta){
 const c=new Database(ruta,{readonly:true})
 try{
  exigir(c.query('PRAGMA integrity_check').get().integrity_check==='ok'&&!c.query('PRAGMA foreign_key_check').get())
  const tablas=c.query("SELECT name FROM sqlite_master WHERE type='table'").all().map(t=>t.name)
  exigir(['usuario','account','session','verification','archivo','stock','material','proyecto','pedido','despacho','comprobante'].every(t=>tablas.includes(t)))
  return c.query('SELECT clave,tipo,tamano_bytes FROM archivo ORDER BY id').all()
 }finally{c.close()}
}
export function copiar108(base,dir,destino){
 exigir(!process.env.VERCEL&&[base,dir,destino].every(isAbsolute)&&lstatSync(base).isFile()&&lstatSync(dir).isDirectory())
 exigir(!existsSync(base+'-wal')&&!existsSync(base+'-journal'))
 mkdirSync(destino,{mode:0o700})
 try{
  const archivos=join(destino,'archivos'),db=join(destino,'base.sqlite')
  mkdirSync(archivos,{mode:0o700})
  const guardar=(ruta,b)=>{
   writeFileSync(ruta,b,{mode:0o600,flag:'wx'})
   const digest=hash(b)
   exigir(hash(readFileSync(ruta))===digest)
   return digest
  }
  const digest=guardar(db,readFileSync(base)),filas=revisar(db),lista=[]
  for(const f of filas){
   exigir(/^[a-f0-9-]{36}\.(pdf|jpg|png|webp)$/i.test(f.clave)&&EXTENSION_POR_TIPO[f.tipo]===f.clave.split('.')[1])
   const origen=join(dir,f.clave),stat=lstatSync(origen)
   exigir(stat.isFile()&&stat.size===f.tamano_bytes&&stat.size<=TAMANO_MAXIMO)
   const b=readFileSync(origen)
   exigir(contenidoCoincide(f.clave,b))
   lista.push({clave:f.clave,digest:guardar(join(archivos,f.clave),b)})
  }
  exigir(hash(readFileSync(base))===digest&&!existsSync(base+'-wal')&&!existsSync(base+'-journal'))
  guardar(join(destino,'manifest.json'),JSON.stringify({fecha:new Date().toISOString(),digest,lista}))
  return {archivos:lista.length,integridad:true}
 }catch(e){rmSync(destino,{recursive:true,force:true});throw e}
}
if(import.meta.main){
 try{console.log(copiar108(process.argv[2],process.argv[3],process.argv[4]))}
 catch{console.error('No se completó el respaldo. Comprueba las rutas, la exportación y los adjuntos.');process.exitCode=1}
}
