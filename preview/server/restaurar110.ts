// Solo en volumen cifrado local. Nunca modifica el respaldo ni elimina objetos remotos.
import {Database} from 'bun:sqlite'
import {readFileSync,rmSync,writeFileSync,lstatSync} from 'node:fs'
import {join,isAbsolute} from 'node:path'
import {createHash} from 'node:crypto'
import {get,put} from '@vercel/blob'
import {copiar108} from './respaldo108'
const hash=b=>createHash('sha256').update(b).digest('hex')
const exigir=ok=>{if(!ok)throw Error('No se pudo validar la restauración')}
function manifiesto(dir){
 const p=join(dir,'manifest.json')
 exigir(lstatSync(p).isFile())
 return JSON.parse(readFileSync(p,'utf8'))
}
export async function restaurar110(origen,destino,io){
 exigir(!process.env.VERCEL&&isAbsolute(origen)&&isAbsolute(destino)&&lstatSync(origen).isDirectory()&&io)
 const inicial=manifiesto(origen)
 const resultado=copiar108(join(origen,'base.sqlite'),join(origen,'archivos'),destino)
 try{
  const local=manifiesto(destino)
  exigir(inicial.digest===local.digest&&JSON.stringify(inicial.lista)===JSON.stringify(local.lista))
  const base=join(destino,'base.sqlite'),db=new Database(base)
  try{
   const enlaces=[]
   for(const {clave,digest} of local.lista){
    const tipo=db.query('SELECT tipo FROM archivo WHERE clave=?').get(clave).tipo
    const bytes=readFileSync(join(destino,'archivos',clave))
    exigir(hash(bytes)===digest)
    const url=await io.guardar(clave,bytes,tipo)
    exigir(/^https:\/\/[a-z0-9-]+\.private\.blob\.vercel-storage\.com\//i.test(url)&&new URL(url).pathname==='/'+clave&&url===new URL(url).origin+'/'+clave)
    exigir(hash(await io.leer(clave))===digest)
    enlaces.push({clave,url})
   }
   db.exec('PRAGMA foreign_keys=ON')
   db.transaction(()=>{
    db.exec('DELETE FROM session; DELETE FROM verification;')
    for(const {clave,url} of enlaces)exigir(db.run('UPDATE archivo SET url=? WHERE clave=?',[url,clave]).changes===1)
    exigir(!db.query('PRAGMA foreign_key_check').get()&&db.query('PRAGMA integrity_check').get().integrity_check==='ok')
   })()
  }finally{db.close()}
  writeFileSync(join(destino,'manifest.json'),JSON.stringify({...local,origen:local.digest,digest:hash(readFileSync(base))}),{mode:0o600})
  return resultado
 }catch(e){rmSync(destino,{recursive:true,force:true});throw e}
}
if(import.meta.main){
 try{
  const token=process.env.EO_ENSAYO_PRIVADO_TOKEN
  exigir(token&&process.argv[4]==='--ensayo-privado')
  const io={
   async guardar(k,bytes,contentType){
    const previo=await get(k,{token,access:'private'})
    if(previo?.statusCode===200){
     await previo.stream.cancel()
     exigir(previo.blob.contentType===contentType)
     return previo.blob.url
    }
    return (await put(k,bytes,{access:'private',token,contentType,addRandomSuffix:false,allowOverwrite:false})).url
   },
   async leer(k){
    const r=await get(k,{token,access:'private'})
    exigir(r?.statusCode===200)
    return Buffer.from(await new Response(r.stream).arrayBuffer())
   }
  }
  console.log(await restaurar110(process.argv[2],process.argv[3],io))
 }catch{console.error('Restauración detenida. Revisar el destino privado antes de reintentar.');process.exitCode=1}
}
