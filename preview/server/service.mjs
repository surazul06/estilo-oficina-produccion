import {pendientes113} from './cierre113'
import {informe104} from './piloto104'
import {plan105,registro105} from './validacion105'
import {resumen100} from './piloto100.mjs'
import {lotes104} from './piloto104'
import {validar103} from './despacho103'
import {registrar100} from './piloto100.mjs'
import {validar99} from './rc99.mjs'
import {validar97} from './ops97.mjs'
import {normalizarTexto} from '../../src/domain/texto.ts'
import {enabled,record} from './activity91.mjs'
import {profile,read90,merge90} from './access90.mjs'
import {validatePlant} from './plant89.mjs'
import {validateCatalog} from './bom87.mjs'
import {searchImages,storeImage} from './serper.mjs'
import {createHash} from 'node:crypto'
const hash=s=>createHash('sha256').update(s).digest('hex')
import {allowed,produccion,propia,branch} from './entorno.mjs'
export {allowed,produccion,branch}
export const storeId='store_tB5Z9lsU5wPY3IFg'
const basePruebas='libsql://eo-v81-pruebas-surazul06.aws-sa-east-1.turso.io'
const fail=status=>{throw Object.assign(Error('Solicitud rechazada'),{status})}
export function settings(e){
 let users=[]
 try{users=JSON.parse(e.V81_USERS||'[]').filter(u=>/^[a-z0-9._-]{1,48}$/i.test(u.id)&&/^[0-9a-f]{64}$/.test(u.hash)&&['admin','editor','consulta'].includes(u.role))}catch{}
 const prod=propia(e)
 const distinta=!!(e.V81_TURSO_TOKEN&&e.V81_TURSO_URL!==e.TURSO_DATABASE_URL&&e.V81_TURSO_TOKEN!==e.TURSO_AUTH_TOKEN)
 // En producción y en el ensayo la base y el almacén son nuevos y propios: nunca los de prueba ni los de la app oficial.
 const sql=distinta&&(prod?/^libsql:\/\/[a-z0-9.-]+$/i.test(e.V81_TURSO_URL||'')&&e.V81_TURSO_URL!==basePruebas:e.V81_TURSO_URL===basePruebas)
 const propio=!!e.V81_BLOB_TOKEN&&e.V81_BLOB_TOKEN!==e.BLOB_READ_WRITE_TOKEN
 const dePruebas=!!e.V81_BLOB_TOKEN?.startsWith('vercel_blob_rw_'+storeId.slice(6)+'_')
 const files=propio&&(prod?e.V81_BLOB_TOKEN.startsWith('vercel_blob_rw_')&&!dePruebas:dePruebas)
 return {users,sql,files,images:!!e.V81_SERPER_KEY?.trim()&&e.V81_SERPER_KEY!==e.SERPER_API_KEY}
}
// Only an administrator may change commercial terms. Warehouse editors can receive against an approved order.
function terms(data){
 const terms=[]
 for(const p of data.orders)for(const l of p.lineas){
  if(!l.compras.length&&!l.cotizaciones.length&&!l.proposals?.length)continue
  terms.push([p.id,!!p.cancelado,l.id,l.materialId,l.color,l.cantidad,l.unidad,l.cotizaciones.map(q=>[q.id,q.proveedor,q.precioUnitario,q.incluyeIgv,q.cantidadDisponible,q.plazoDias,q.referencia,q.fecha]),l.proposals,
   l.compras.map(k=>[k.id,k.proveedor,k.proveedorId,k.cantidad,k.precioUnitario,k.incluyeIgv,k.fecha,k.proposalId,k.quoteId,k.by,k.plazoDias,k.pagos,!!k.anulada])])
 }
 return JSON.stringify([data.suppliers85||[],terms])
}
export async function state(db,user,method,body,head=false,users=[]){
 const row=db.leer94?await db.leer94(head):(await db.execute('SELECT revision, actor, saved '+(head?", json_extract(payload,'$.disabled91') as disabled":', payload')+' FROM eo_v81 WHERE id=1')).rows[0]
 if(method==='GET'){
  if(!row)return {rev:0}
  const doc=head?null:JSON.parse(row.payload)
  enabled(head?{disabled91:JSON.parse(row.disabled||"[]")}:doc,user)
  if(doc)delete doc.history91
  return {rev:Number(row.revision),by:row.actor,at:row.saved,...(head?{}:{area:profile(user,doc),data:read90(doc,user.role==='admin')})}
 }
 if(user.role==='consulta'||method!=='PUT')fail(403)
 let {rev,data}=body||{}
 if(!Number.isSafeInteger(rev)||rev<0||rev!==Number(row?.revision||0))fail(409)
 if(!data||data.sample!==false||!['mats','orders','docs','imports','pieces','moves','tools','pendingLengths','cutLog'].every(k=>Array.isArray(data[k]))||!data.mats.length)fail(422)
 if(data.mats.some(m=>!m?.id||typeof m.nombre!=='string'||!Array.isArray(m.stock)||m.stock.some(s=>!Number.isFinite(s.cantidad)||s.cantidad<0)))fail(422)
 const previous=row?JSON.parse(row.payload):{orders:[]}
 enabled(previous,user)
 const saved=new Date().toISOString()
 const {history91,...prior}=previous
 data={...data}
 delete data.history91
 data=merge90(data,prior,user,users)
 validar97(data,previous,user,users)
 validar99(data,previous,user)
 const ops=data.production86??[],codes=new Set(),ids=new Set()
 if(!Array.isArray(ops))fail(422)
 for(const o of ops){
  const code=typeof o?.code==='string'&&o.code.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
  if(!code||codes.has(code)||!o.id||ids.has(o.id)||!Array.isArray(o.lines)||!o.lines.length)fail(422)
  ids.add(o.id);codes.add(code)
  for(const l of o.lines){
   const m=data.mats.find(x=>x.id===l?.mid)
   if(!m||m.unidadCompra!==l.unit||!Number.isFinite(l.qty)||l.qty<=0)fail(422)
   if(['tubo','perfil'].includes(m.tipo)&&l.unit==='m'&&(!Number.isInteger(l.qty)||l.qty>500||!Number.isInteger(l.length)||l.length<1||l.length>(m.standard||30000)||!Number.isInteger(l.kerf)||l.kerf<0||l.kerf>50))fail(422)
  }
 }
 for(const old of previous.production86||[]){
  const next=ops.find(x=>x.id===old.id)
  if(!next||old.projectId94!==next.projectId94||old.code!==next.code||JSON.stringify(old.lines)!==JSON.stringify(next.lines))fail(409)
 }
 try{validateCatalog(data,previous,user.role==='admin',user.id)}catch{fail(422)}
 if(user.role!=='admin'){
  if(terms(data)!==terms(previous))fail(403)
 }
 const costs=data.costs88??[],oldCosts=previous.costs88??[]
 if(!Array.isArray(costs)||JSON.stringify(costs.slice(0,oldCosts.length))!==JSON.stringify(oldCosts))fail(409)
 for(const c of costs.slice(oldCosts.length)){
  if(user.role!=='admin'||c?.by!==user.id)fail(403)
  if(!data.products87?.some(p=>p.id===c.productId&&p.versions.some(v=>v.token===c.token))||!Array.isArray(c.items)||!Number.isFinite(c.total)||c.total<0)fail(422)
 }
 try{validatePlant(data,previous,user)}catch{fail(422)}
 lotes104(data,previous,profile(user,previous),user.id)
 validar103(data,previous,profile(user,previous),user.id)
 data.history91=record(previous,data,user,users,rev+1,saved)
 const payload=JSON.stringify(data)
 if(Buffer.byteLength(payload)>1500000)fail(413)
 if(db.guardar94){
  if(user.role!=='admin'&&JSON.stringify(data.projects94)!==JSON.stringify(previous.projects94))fail(403)
  if(JSON.stringify(data.resolved94)!==JSON.stringify(previous.resolved94)){
   if(user.role!=='admin')fail(403)
   for(const [k,x] of Object.entries(previous.resolved94||{}))if(JSON.stringify(data.resolved94?.[k])!==JSON.stringify(x))fail(409)
   for(const [k,x] of Object.entries(data.resolved94||{})){
    if(previous.resolved94?.[k])continue
    const issue=previous.review94?.[k]
    if(!/^(0|[1-9]\d*)$/.test(k)||!issue||x?.by!==user.id||!Number.isFinite(x.qty))fail(422)
    const item=data.mats.find(m=>m.id===issue.mid)
    const saldo=item?.stock.find(s=>normalizarTexto(s.color||'')===normalizarTexto(issue.color||''))
    if(saldo?.cantidad!==x.qty)fail(422)
   }
  }
  await db.guardar94(data,previous,rev,user.id,saved)
  return {rev:rev+1,by:user.id,at:saved}
 }
 const result=await db.execute(rev?{sql:'UPDATE eo_v81 SET revision=revision+1,payload=?,actor=?,saved=? WHERE id=1 AND revision=?',args:[payload,user.id,saved,rev]}:{sql:'INSERT OR IGNORE INTO eo_v81(id,revision,payload,actor,saved) VALUES(1,1,?,?,?)',args:[payload,user.id,saved]})
 if(result.rowsAffected!==1)fail(409)
 return {rev:rev+1,by:user.id,at:saved}
}
export async function serve(e,req,db,blob,fetcher=fetch,ejecutar92,identidadSesion){
 if(!allowed(e))fail(403)
 const c=settings(e),{op,method,key,body,file}=req
 if(op==='status'&&method==='GET'){
  let sql=false
  if(c.sql)try{
   await (await db()).execute('SELECT id,revision,actor,saved,payload FROM eo_v81 LIMIT 0')
   sql=true
  }catch{ /* No exponer detalles de conexión ni credenciales en el diagnóstico. */ }
  let files=false
  if(c.files)try{
   const result=await blob.list({prefix:'v81/health/',limit:1,token:e.V81_BLOB_TOKEN,abortSignal:AbortSignal.timeout(6000)})
   files=Array.isArray(result.blobs)
  }catch{ /* No devolver rutas ni errores del proveedor. */ }
  return {version:'11.5',users:!!c.users.length,sql,files,images:c.images}
 }
 if(!identidadSesion&&!/^[a-f0-9]{64}$/.test(key||''))fail(401)
 const user=identidadSesion?c.users.find(u=>u.id===identidadSesion):c.users.find(u=>u.hash===hash(key))
 if(!user)fail(401)
 if(op==='copia96'){
  if(user.role!=='admin'||method!=='PUT'||!c.sql||!c.files)fail(403)
  return (await db()).copia96(blob.privado)
 }
 if(op==='ensayo106'){
  if(user.role!=='admin'||method!=='GET'||!c.sql)fail(403)
  const base=await db()
  const row=await base.leer94(),d=JSON.parse(row.payload)
  enabled(d,user)
  const {corte}=resumen100(d,Number(row.revision))
  const pendientes=pendientes113(informe104(d),plan105(d,c.users,corte))
  if(!(await base.execute("SELECT name FROM sqlite_master WHERE name='eo115_informe_migracion'")).rows.length)return {ensayo:null}
  const f=(await base.execute('SELECT resumen FROM eo115_informe_migracion WHERE id=1')).rows[0]
  return {ensayo:f?{...JSON.parse(f.resumen),pendientes,revisionActual:Number(row.revision)}:null}
 }
 if(op==='validacion105'){
  if(!c.sql)fail(403)
  const base=await db()
  if(method==='PUT')return registro105(base,user,body,c.users)
  if(method!=='GET')fail(403)
  const row=await base.leer94(),d=JSON.parse(row.payload),rev=Number(row.revision)
  enabled(d,user)
  const {corte}=resumen100(d,rev)
  const filas=plan105(d,c.users,corte)
  return {rev,corte,cuentas:user.role==='admin'?filas:filas.filter(x=>x.id===user.id)}
 }
 if(op==='piloto100'){
  if(user.role!=='admin'||method!=='PUT'||!c.sql)fail(403)
  return registrar100(await db(),user,body)
 }
 if(op==='control95'){
  if(user.role!=='admin'||method!=='GET'||!c.sql)fail(403)
  return (await db()).control95()
 }
 if(op==='rc92'){
  if(user.role!=='admin'||method!=='PUT')fail(403)
  if(!body||body.sample!==false||!Array.isArray(body.mats)||!Array.isArray(body.orders))fail(422)
  if(Buffer.byteLength(JSON.stringify(body))>1500000)fail(413)
  try{return await ejecutar92(body)}catch{fail(422)}
 }
 if(op==='activity'&&method==='GET'){
  if(user.role!=='admin')fail(403)
  if(!c.sql)fail(503)
  const cliente=await db()
  const row=cliente.leer94?await cliente.leer94():(await cliente.execute('SELECT revision,payload FROM eo_v81 WHERE id=1')).rows[0]
  return {rev:Number(row?.revision||0),events:row?(JSON.parse(row.payload).history91||[]).reverse():[]}
 }
 if(user.role!=='admin'&&db&&['file','images','me'].includes(op)){
  if(!c.sql)fail(503)
  const {area}=await state(await db(),user,'GET')
  if(method!=='GET'&&(area==='consulta'||area==='planta'))fail(403)
 }
 if(op==='members'&&method==='GET'){
  if(user.role!=='admin')fail(403)
  return {members:c.users.map(({id,role})=>({id,role}))}
 }
 if(op==='me'&&method==='GET')return {id:user.id,role:user.role}
 if(user.role==='consulta'&&method!=='GET')fail(403)
 if(op==='state'||op==='head'){
 if(!c.sql)fail(503)
 if(op==='head'&&method!=='GET')fail(403)
 return state(await db(),user,method,body,op==='head',c.users)
 }
 if(op==='file'){
 if(!c.files)fail(503)
 if(!/^[0-9a-f-]{36}$/.test(file||''))fail(400)
 const name='v81/'+file,options={access:'private',token:e.V81_BLOB_TOKEN}
 if(method==='GET'){
 if(!db)fail(403)
 const base=await db()
 const {data}=await state(base,user,'GET')
 const {adjuntos96}=await import('./backup96.ts')
 if(!data||!adjuntos96(data).includes(file))fail(404)
 const obj=await blob.get(name,{...options,useCache:false})
 if(!obj?.stream)fail(404)
 return {binary:obj.stream,type:obj.blob.contentType}
 }
 if(method!=='PUT'||!Buffer.isBuffer(body)||!body.length||body.length>4000000)fail(413)
 const type=['image/jpeg','image/png','image/webp','application/pdf'].includes(req.mime)?req.mime:'application/octet-stream'
 await blob.put(name,body,{...options,addRandomSuffix:false,allowOverwrite:false,contentType:type})
 return {ok:true}
 }
 if(op==='images'&&method==='POST'){
 if(!c.images)fail(503)
 if(body?.action==='save'){
  if(!c.files)fail(503)
  return storeImage(body.url,e.V81_BLOB_TOKEN,blob,fetcher)
 }
 if(typeof body?.q!=='string'||!body.q.trim()||body.q.length>150)fail(400)
 return searchImages(e.V81_SERPER_KEY.trim(),body.q.trim(),fetcher)
 }
 fail(404)
}
