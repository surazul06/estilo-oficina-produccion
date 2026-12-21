import {team,request,replica} from './session81'
const db=()=>new Promise((ok,no)=>{const req=indexedDB.open(replica?'eo-rc-'+replica:'eo-v8-files',1);req.onupgradeneeded=()=>req.result.createObjectStore("files");req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)})
async function file(id,blob?){const d=await db();return new Promise((ok,no)=>{const t=d.transaction("files",blob?"readwrite":"readonly"),s=t.objectStore("files"),r=blob?s.put(blob,id):s.get(id);t.oncomplete=()=>{d.close();ok(r.result)};t.onabort=()=>no(t.error)})}
export async function subirArchivo(f){
 const id=crypto.randomUUID()
 if(!team||replica)return file(id,f)
 if(f.size>4000000)throw Error('El límite por adjunto compartido es de 4 MB')
 await request('file&id='+id,f)
 return id
}
export const urlArchivo=async id=>URL.createObjectURL(team?(replica&&await file(id))||await request('file&id='+id):await file(id))
