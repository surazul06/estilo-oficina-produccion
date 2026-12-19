import {randomUUID} from 'node:crypto'
const thumb=url=>typeof url==='string'&&url.length<=2048&&/^https:\/\/encrypted-tbn[0-3]\.gstatic\.com\/[^\s\\]+$/.test(url)
const limit=1024*1024
function source(item){
 try{
  const u=new URL(item.link)
  if(u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=1500)return {source:u.hostname,page:u.href}
 }catch{}
 return {source:String(item.domain||'Google Imágenes').slice(0,120)}
}
export async function searchImages(key,query,fetcher){
 try{
  const r=await fetcher('https://google.serper.dev/images',{method:'POST',redirect:'error',headers:{'X-API-KEY':key,'content-type':'application/json'},body:JSON.stringify({q:query,gl:'pe',hl:'es',num:10}),signal:AbortSignal.timeout(9000)})
  if(!r.ok)return {error:({401:'key',403:'key',402:'credits',429:'quota'})[r.status]||'provider'}
  const json=await r.json()
  if(!Array.isArray(json.images))return {error:'provider'}
  const seen=new Set(),items=[]
  for(const i of json.images){
   if(!thumb(i?.thumbnailUrl)||seen.has(i.thumbnailUrl))continue
   seen.add(i.thumbnailUrl)
   items.push({url:i.thumbnailUrl,title:String(i.title||'Referencia').slice(0,170),...source(i)})
   if(items.length===8)break
  }
  return {items}
 }catch{return {error:'provider'}}
}
export async function storeImage(url,token,blob,fetcher){
 if(!thumb(url))return {error:'invalid'}
 try{
  const r=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(7000)})
  if(!r.ok||!r.body||Number(r.headers.get('content-length'))>limit)return {error:'invalid'}
  const chunks=[]
  let size=0
  for await(const chunk of r.body){
   size+=chunk.length
   if(size>limit)return {error:'invalid'}
   chunks.push(chunk)
  }
  const data=Buffer.concat(chunks)
  const mime=r.headers.get('content-type')?.split(';')[0]
  const valid=(mime==='image/jpeg'&&data.subarray(0,3).toString('hex')==='ffd8ff')||
   (mime==='image/png'&&data.subarray(0,8).toString('hex')==='89504e470d0a1a0a')||
   (mime==='image/webp'&&data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP')
  if(!valid)return {error:'invalid'}
  const archivoId=randomUUID()
  await blob.put('v81/'+archivoId,data,{token,access:'private',contentType:mime,addRandomSuffix:false,allowOverwrite:false})
  return {archivoId}
 }catch{return {error:'save'}}
}
