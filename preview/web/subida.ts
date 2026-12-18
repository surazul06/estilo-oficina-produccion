const db=()=>new Promise((ok,no)=>{const req=indexedDB.open('eo-v8-files',1);req.onupgradeneeded=()=>req.result.createObjectStore("files");req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)})
async function file(id,blob?){const d=await db();return new Promise((ok,no)=>{const t=d.transaction("files",blob?"readwrite":"readonly"),s=t.objectStore("files"),r=blob?s.put(blob,id):s.get(id);t.oncomplete=()=>{d.close();ok(r.result)};t.onabort=()=>no(t.error)})}
export const subirArchivo=f=>file(crypto.randomUUID(),f)
export const urlArchivo=async id=>URL.createObjectURL(await file(id))
