import {test,expect} from 'bun:test'
import {Database} from 'bun:sqlite'
import {createHash,randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {branch,serve,settings} from './service.mjs'
const users=['admin','editor','consulta'].map(role=>({role,key:randomBytes(32).toString('hex')}))
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:branch,
 V81_USERS:JSON.stringify(users.map(({key,role})=>({id:role,role,hash:createHash('sha256').update(key).digest('hex')}))),
 V81_TURSO_URL:'libsql://eo-v81-pruebas-surazul06.aws-sa-east-1.turso.io',V81_TURSO_TOKEN:'mock'}
const data={mats:[{id:'a',nombre:'a',stock:[]}],orders:[],pieces:[],docs:[],tools:[],imports:[],moves:[],cutLog:[],pendingLengths:[],sample:false}
function setup(){
 const sql=new Database(':memory:')
 sql.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'))
 const db=()=>({execute:q=>typeof q==='string'?{rows:sql.query(q).all()}:{rowsAffected:sql.query(q.sql).run(...q.args).changes}})
 return (id,method='GET',body,op='state')=>serve(env,{op,method,body,key:users[id]?.key},db)
}
test('Nunca usa las credenciales heredadas ni funciona en producción',async()=>{
 const prod={...env,VERCEL_ENV:'production'}
 expect(settings({TURSO_DATABASE_URL:'url',TURSO_AUTH_TOKEN:'t',SERPER_API_KEY:'x',BLOB_READ_WRITE_TOKEN:'x'}).sql).toBe(false)
 expect(settings({...env,TURSO_DATABASE_URL:env.V81_TURSO_URL}).sql).toBe(false)
 await expect(serve(prod,{op:'status',method:'GET'})).rejects.toMatchObject({status:403})
})
test('Sesión, lectura y dos escrituras concurrentes',async()=>{
 const call=setup()
 await expect(call(99)).rejects.toMatchObject({status:401})
 await expect(call(2,'PUT',{rev:0,data})).rejects.toMatchObject({status:403})
 expect((await call(0,'PUT',{rev:0,data})).rev).toBe(1)
 expect((await call(2)).data).toEqual(data)
 const results=await Promise.allSettled([0,1].map(i=>call(i,'PUT',{rev:1,data})))
 expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1)
 expect(results.find(r=>r.status==='rejected').reason.status).toBe(409)
 expect((await call(2)).rev).toBe(2)
})
test('No se admite un saldo negativo ni una muestra',async()=>{
 for(const d of [{...data,sample:true},{...data,mats:[{id:'m',nombre:'m',stock:[{cantidad:-1}]}]}])
 await expect(setup()(0,'PUT',{rev:0,data:d})).rejects.toMatchObject({status:422})
})
test('Serper recibe solo la consulta y descarta orígenes ajenos',async()=>{
 const req={method:'POST',op:'images',body:{q:'bisagra',secret:'excluir'},key:users[1].key}
 await expect(serve(env,req)).rejects.toMatchObject({status:503})
 const r=await serve({...env,V81_SERPER_KEY:'mock'},req,null,null,async (url,opt)=>{
 expect(opt.body).not.toContain('excluir')
 return Response.json({images:[{thumbnailUrl:'https://encrypted-tbn0.gstatic.com/a'},{thumbnailUrl:'http://localhost'}]})})
 expect(r.items.length).toBe(1)
})
test('Adjuntos requieren el almacén privado y rechazan cambios de lectores',async()=>{
 const {storeId}=await import('./service.mjs')
 const file=crypto.randomUUID(),req={op:'file',method:'PUT',file,body:Buffer.from('prueba'),key:users[1].key}
 const config={...env,V81_BLOB_TOKEN:'vercel_blob_rw_'+storeId.slice(6)+'_mock'}
 await expect(serve(env,req)).rejects.toMatchObject({status:503})
 await expect(serve(config,{...req,key:users[2].key})).rejects.toMatchObject({status:403})
 await expect(serve(config,{...req,file:'../otro'})).rejects.toMatchObject({status:400})
 const result=await serve(config,req,null,{put:async (name,b,o)=>{expect(name).toBe('v81/'+file);expect(o.access).toBe('private');expect(o.allowOverwrite).toBe(false)}})
 expect(result.ok).toBe(true)
})

test('Solo acepta la base regional de prueba y un token independiente',()=>{
 expect(settings(env).sql).toBe(true)
 for(const url of [env.V81_TURSO_URL+'.example.com',env.V81_TURSO_URL.replace('eo-v81-pruebas','estilo-oficina'),'libsql://eo-v81-test.turso.io'])
  expect(settings({...env,V81_TURSO_URL:url}).sql).toBe(false)
 expect(settings({...env,TURSO_AUTH_TOKEN:env.V81_TURSO_TOKEN}).sql).toBe(false)
})
test('Estado verifica la tabla de prueba sin leer registros ni publicar errores',async()=>{
 const req={op:'status',method:'GET'}
 const sql=new Database(':memory:')
 const db=()=>({execute:q=>sql.query(q).all()})
 expect((await serve(env,req,db)).sql).toBe(false)
 sql.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'))
 expect((await serve(env,req,db)).sql).toBe(true)
 let called=false
 expect((await serve({...env,V81_TURSO_TOKEN:''},req,()=>{called=true})).sql).toBe(false)
 expect(called).toBe(false)
 sql.close()
})
test('Diagnóstico de Blob exige acceso real sin devolver nombres de adjuntos',async()=>{
 const {storeId}=await import('./service.mjs')
 const config={...env,V81_BLOB_TOKEN:'vercel_blob_rw_'+storeId.slice(6)+'_mock'}
 const req={op:'status',method:'GET'}
 const ok=await serve(config,req,null,{list:async opts=>{
  expect(opts.token).toBe(config.V81_BLOB_TOKEN)
  expect(opts.prefix).toBe('v81/health/')
  return {blobs:[{pathname:'confidencial'}]}
 }})
 expect(ok.files).toBe(true)
 expect(JSON.stringify(ok)).not.toContain('confidencial')
 expect((await serve(config,req,null,{list:async()=>{throw Error('denegado')}})).files).toBe(false)
})
test('La clave habilita el rol administrador y su huella no permite iniciar sesión',async()=>{
 const req={op:'me',method:'GET',key:users[0].key}
 expect(await serve(env,req)).toEqual({id:'admin',role:'admin'})
 const fingerprint=JSON.parse(env.V81_USERS)[0].hash
 await expect(serve(env,{...req,key:fingerprint})).rejects.toMatchObject({status:401})
})
test('Serper no usa claves heredadas ni permite consultar a usuarios de lectura',async()=>{
 const req={method:'POST',op:'images',key:users[1].key,body:{q:'perfil'}}
 let calls=0
 const send=(e,r)=>serve(e,r,null,null,async()=>{calls++})
 await expect(send({...env,SERPER_API_KEY:'prod'},req)).rejects.toMatchObject({status:503})
 await expect(send({...env,SERPER_API_KEY:'prod',V81_SERPER_KEY:'prod'},req)).rejects.toMatchObject({status:503})
 await expect(send({...env,V81_SERPER_KEY:'mock'},{...req,key:users[2].key})).rejects.toMatchObject({status:403})
 expect(calls).toBe(0)
})
test('Serper elimina duplicados, conserva la fuente y distingue falta de cuota',async()=>{
 const req={method:'POST',op:'images',key:users[1].key,body:{q:' perfil '}}
 const send=fetcher=>serve({...env,V81_SERPER_KEY:'mock'},req,null,null,fetcher)
 const img={thumbnailUrl:'https://encrypted-tbn0.gstatic.com/images?q=sample',link:'https://marca.example/perfil'}
 const r=await send(async (url,init)=>{
  expect(url).toBe('https://google.serper.dev/images')
  expect(JSON.parse(init.body)).toEqual({q:'perfil',gl:'pe',hl:'es',num:10})
  return Response.json({images:[img,img,{thumbnailUrl:'https://other.example/a'}]})
 })
 expect(r.items.length).toBe(1)
 expect(r.items[0].source).toBe('marca.example')
 expect(await send(()=>new Response('',{status:429}))).toEqual({error:'quota'})
})
test('La referencia se guarda en Blob privado sin enviar la clave al servidor de miniaturas',async()=>{
 const {storeId}=await import('./service.mjs')
 const config={...env,V81_SERPER_KEY:'mock',V81_BLOB_TOKEN:'vercel_blob_rw_'+storeId.slice(6)+'_mock'}
 const url='https://encrypted-tbn1.gstatic.com/images?q=test'
 let files=0
 const send=(source,type='image/jpeg')=>serve(config,{method:'POST',op:'images',key:users[1].key,body:{action:'save',url:source}},null,{
  put:async(name,data,opts)=>{expect(opts.access).toBe('private');expect(opts.token).toBe(config.V81_BLOB_TOKEN);expect(name.startsWith('v81/')).toBe(true);files++}
 },async (u,opt)=>{
  expect(u).toBe(url)
  expect(opt.headers).toBeUndefined()
  expect(opt.redirect).toBe('error')
  return new Response(new Uint8Array([255,216,255,224]),{headers:{'Content-Type':type}})
 })
 expect((await send(url)).archivoId).toHaveLength(36)
 expect(await send('https://other.example/')).toEqual({error:'invalid'})
 expect(await send(url,'text/html')).toEqual({error:'invalid'})
 expect(files).toBe(1)
})
test('Almacén solicita y recibe pero no aprueba ni cambia importes',async()=>{
 const call=setup()
 const line={id:'l',materialId:'a',cantidad:1,cotizaciones:[],compras:[]}
 const d={...data,orders:[{id:'p',lineas:[line]}]}
 expect((await call(1,'PUT',{rev:0,data:d})).rev).toBe(1)
 const k={id:'k',cantidad:1,proveedor:'A',precioUnitario:5,recepciones:[],pagos:[]}
 line.compras.push(k)
 await expect(call(1,'PUT',{rev:1,data:d})).rejects.toMatchObject({status:403})
 expect((await call(0,'PUT',{rev:1,data:d})).rev).toBe(2)
 k.recepciones.push({cantidad:1})
 expect((await call(1,'PUT',{rev:2,data:d})).rev).toBe(3)
 k.precioUnitario=7
 await expect(call(1,'PUT',{rev:3,data:d})).rejects.toMatchObject({status:403})
})
test('Conserva la OP y sus requerimientos al sincronizar, incluso desde una versión anterior',async()=>{
 const call=setup()
 const op={id:'op',code:'OP-86',lines:[{mid:'a',unit:'unidad',qty:4}]}
 const d={...data,mats:[{...data.mats[0],unidadCompra:'unidad'}],production86:[op]}
 expect((await call(1,'PUT',{rev:0,data:d})).rev).toBe(1)
 await expect(call(0,'PUT',{rev:1,data})).rejects.toMatchObject({status:409})
 await expect(call(1,'PUT',{rev:1,data:{...d,production86:[op,{...op,id:'otro',code:' op-86 '}]}})).rejects.toMatchObject({status:422})
 op.lines[0].qty=2
 await expect(call(1,'PUT',{rev:1,data:d})).rejects.toMatchObject({status:409})
})
test('Catálogo compartido · el editor prepara, Administración publica y la OP respeta la BOM',async()=>{
 const call=setup()
 const v={name:'Mesa',family:'Educativo',width:900,depth:450,height:750,rev:1,base:1,lines:[{mid:'a',unit:'unidad',type:'accesorio',qty:2,waste:0}]}
 const p={id:'prod',sku:'M1',versions:[],draft:v}
 const d={...data,mats:[{id:'a',nombre:'a',tipo:'accesorio',unidadCompra:'unidad',stock:[{cantidad:0}]}],products87:[p]}
 expect((await call(1,'PUT',{rev:0,data:d})).rev).toBe(1)
 p.versions.push({...v,approvedBy:'admin',published:'2026-12-20'})
 delete p.draft
 await expect(call(1,'PUT',{rev:1,data:d})).rejects.toMatchObject({status:422})
 expect((await call(0,'PUT',{rev:1,data:d})).rev).toBe(2)
 const op={id:'o',code:'1',product:'3 × Mesa · M1 · Rev. 1',bom87:{productId:'prod',rev:1,units:3},lines:[{offcut:null,mid:'a',color:null,qty:5,unit:'unidad',length:null,kerf:null}]}
 await expect(call(1,'PUT',{rev:2,data:{...d,production86:[op]}})).rejects.toMatchObject({status:422})
 op.lines[0].qty=6
 expect((await call(1,'PUT',{rev:2,data:{...d,production86:[op]}})).rev).toBe(3)
 p.versions[0].name='Otra'
 await expect(call(0,'PUT',{rev:3,data:{...d,production86:[op]}})).rejects.toMatchObject({status:422})
})
test('Estimaciones compartidas · solo administración puede añadir y el historial no se sobrescribe',async()=>{
 const call=setup()
 const v={name:'Mesa',token:'ficha',family:'Educativo',width:900,depth:450,height:750,rev:1,base:1,approvedBy:'admin',published:'2026-12-20',lines:[{mid:'a',unit:'unidad',type:'accesorio',qty:2,waste:0}]}
 const d={...data,mats:[{id:'a',nombre:'a',tipo:'accesorio',unidadCompra:'unidad',stock:[{cantidad:0}]}],products87:[{id:'prod',sku:'M1',versions:[v]}]}
 await call(0,'PUT',{rev:0,data:d})
 const saved={...d,costs88:[{productId:'prod',token:'ficha',items:[{amount:10}],total:10,by:'admin'}]}
 await expect(call(1,'PUT',{rev:1,data:saved})).rejects.toMatchObject({status:403})
 expect((await call(0,'PUT',{rev:1,data:saved})).rev).toBe(2)
 await expect(call(0,'PUT',{rev:2,data:d})).rejects.toMatchObject({status:409})
})
test('Planta compartida · administración programa, edición registra y consulta solo lee',async()=>{
 const call=setup()
 const t={id:'t',kind:'plan',op:'o',at:'2026-12-20T10:00:00Z',by:'admin',station:'Corte',worker:'Taller',machine:'A',date:'2026-12-20',start:480,duration:60,target:10}
 const d={...data,production86:[{id:'o',code:'OP',lines:[{mid:'a',qty:10}]}],plant89:[t]}
 await expect(call(1,'PUT',{rev:0,data:{...d,plant89:[{...t,by:'editor'}]}})).rejects.toMatchObject({status:422})
 expect((await call(0,'PUT',{rev:0,data:d})).rev).toBe(1)
 d.plant89.push({kind:'start',id:'s',op:'o',task:'t',at:t.at,by:'editor'})
 await expect(call(2,'PUT',{rev:1,data:d})).rejects.toMatchObject({status:403})
 expect((await call(1,'PUT',{rev:1,data:d})).rev).toBe(2)
 t.duration=90
 await expect(call(0,'PUT',{rev:2,data:d})).rejects.toMatchObject({status:422})
})

test('V9 · directorio administrativo sin secretos',async()=>{
 const directory=i=>serve(env,{op:'members',method:'GET',key:users[i].key})
 await expect(directory(1)).rejects.toMatchObject({status:403})
 expect((await directory(0)).members).toEqual(users.map(({role})=>({id:role,role})))
})
test('V9 · Planta registra avances sin modificar el inventario ni los costos protegidos',async()=>{
 const call=setup(),t={id:'t',kind:'plan',op:'o',at:'2026-12-20T10:00:00Z',by:'admin',station:'Corte',worker:'Taller',machine:'A',date:'2026-12-20',start:480,duration:60,target:10}
 const cost={kind:'cost',id:'c',op:'o',at:t.at,by:'admin',materials:100,other:2,labRate:3,macRate:5}
 const d={...data,production86:[{id:'o',code:'OP',lines:[{mid:'a',qty:10}]}],plant89:[t,cost],scopes90:[{id:'editor',area:'planta'}]}
 await call(0,'PUT',{rev:0,data:d})
 const s=await call(1)
 expect(s.area).toBe('planta')
 expect(s.data.plant89).toEqual([t])
 expect((await call(2)).data.plant89).toEqual([t])
 for(const changes of [{mats:[{...data.mats[0],stock:[{cantidad:2}]}]},{scopes90:[]},{plant89:[t,cost]}])
  await expect(call(1,'PUT',{rev:1,data:{...s.data,...changes}})).rejects.toMatchObject({status:403})
 s.data.plant89.push({kind:'start',id:'s',op:'o',task:'t',at:t.at,by:'editor'})
 expect((await call(1,'PUT',{rev:1,data:s.data})).rev).toBe(2)
 expect((await call(0)).data.plant89).toEqual([t,cost,s.data.plant89[1]])
})
test('V9 · solo se limitan editores y se impide escribir fuera del área',async()=>{
 const call=setup(),scoped=(area,id='editor')=>({...data,scopes90:[{id,area}]})
 await expect(call(0,'PUT',{rev:0,data:scoped('admin')})).rejects.toMatchObject({status:422})
 await expect(call(0,'PUT',{rev:0,data:scoped('editor','consulta')})).rejects.toMatchObject({status:403})
 await call(0,'PUT',{rev:0,data:scoped('almacen')})
 await expect(call(1,'PUT',{rev:1,data:{...scoped('almacen'),plant89:[{kind:'start'}]}})).rejects.toMatchObject({status:403})
 await call(1,'PUT',{rev:1,data:scoped('almacen')})
 await call(0,'PUT',{rev:2,data:scoped('consulta')})
 await expect(call(1,'PUT',{rev:3,data:scoped('consulta')})).rejects.toMatchObject({status:403})
})

test('V9.1 · historial del servidor por versión, sin aceptar eventos del cliente ni registrar conflictos',async()=>{
 const call=setup(),get=i=>call(i,'GET',null,'activity')
 await call(0,'PUT',{rev:0,data:{...data,history91:[{by:'inventado'}]}})
 await expect(call(0,'PUT',{rev:0,data})).rejects.toMatchObject({status:409})
 await call(1,'PUT',{rev:1,data:{...data,tools:[{id:'x'}]}})
 const log=await get(0)
 expect(log.events.map(x=>[x.rev,x.by,x.modules])).toEqual([[2,'editor',['Almacén']],[1,'admin',['Almacén']]])
 expect((await call(0)).data.history91).toBeUndefined()
 for(const i of [1,2])await expect(get(i)).rejects.toMatchObject({status:403})
})
test('V9.1 · suspensión y reactivación para usuarios operativos',async()=>{
 const call=setup(),disabled={...data,disabled91:['editor','consulta']}
 await expect(call(1,'PUT',{rev:0,data:disabled})).rejects.toMatchObject({status:403})
 await expect(call(0,'PUT',{rev:0,data:{...data,disabled91:['admin']}})).rejects.toMatchObject({status:422})
 await call(0,'PUT',{rev:0,data:disabled})
 for(const i of [1,2])for(const op of ['head','me','state','file','images'])await expect(call(i,'GET',null,op)).rejects.toMatchObject({status:403})
 await expect(call(1,'PUT',{rev:1,data})).rejects.toMatchObject({status:403})
 await call(0,'PUT',{rev:1,data})
 expect((await call(1)).rev).toBe(2)
 expect((await call(0,'GET',null,'activity')).events[0].changes).toContain('editor · suspendido → editor')
})
test('V9.2 · ensayo solo para administración y sin acceso al cliente compartido',async()=>{
 const ejecutar=async datos=>({total:datos.mats.length})
 const run=(id,method='PUT',body=data)=>serve(env,{key:users[id].key,op:'rc92',method,body},()=>{throw Error('No debe consultar Turso')},null,null,ejecutar)
 for(const id of [1,2])await expect(run(id)).rejects.toMatchObject({status:403})
 await expect(run(0,'GET')).rejects.toMatchObject({status:403})
 expect((await run(0)).total).toBe(1)
})
