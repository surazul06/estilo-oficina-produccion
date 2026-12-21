import {createHash,randomUUID} from 'node:crypto'
import {ejecutar92} from './runtime92'
const hash=b=>createHash('sha256').update(b).digest('hex')
const exigir=ok=>{if(!ok)throw Object.assign(Error('Copia incompleta'),{status:422})}
export function adjuntos96(d){
 const ids=new Set<string>()
 JSON.stringify(d,(k,v)=>{
  if(['archivoId','fileId','photo','pdf','imagenArchivoId','fichaArchivoId'].includes(k)&&typeof v==='string'&&/^[0-9a-f-]{36}$/i.test(v))ids.add(v)
  return v
 })
 return [...ids]
}
export async function respaldar96(io,payload,revision){
 const raiz='piloto96/'+revision+'-'+randomUUID()+'/'
 const archivos=[]
 for(const id of adjuntos96(JSON.parse(payload))){
  const b=await io.read('v81/'+id)
  exigir(b?.length)
  await io.write(raiz+id,b)
  archivos.push({id,digest:hash(b)})
 }
 const manifiesto=Buffer.from(JSON.stringify({revision,archivos,payload}))
 await io.write(raiz+'respaldo.json',manifiesto)
 const copia=await io.read(raiz+'respaldo.json')
 exigir(copia&&hash(copia)===hash(manifiesto))
 const restaurado=JSON.parse(copia.toString())
 for(const x of restaurado.archivos){
  const b=await io.read(raiz+x.id)
  exigir(b&&hash(b)===x.digest)
 }
 const r=await ejecutar92(JSON.parse(restaurado.payload))
 exigir(r.reversion)
 return {revision,archivos:archivos.length,recuperada:true,referencia:raiz,digest:hash(copia)}
}
export function privado96(token,blob){
 return {
  async read(path){
   const r=await blob.get(path,{access:'private',token,useCache:false,abortSignal:AbortSignal.timeout(12000)})
   if(!r?.stream)return null
   return Buffer.from(await new Response(r.stream).arrayBuffer())
  },
  async write(path,bytes){
   await blob.put(path,bytes,{access:'private',token,addRandomSuffix:false,allowOverwrite:false,contentType:'application/octet-stream',abortSignal:AbortSignal.timeout(12000)})
  }
 }
}
