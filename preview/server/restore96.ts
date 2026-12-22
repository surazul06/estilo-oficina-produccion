import {createClient} from '@libsql/client'
import {createHash} from 'node:crypto'
import {almacen96,control96} from './pilot96'
import {adjuntos96} from './backup96'
const exigir=x=>{if(!x)throw Error('El respaldo no coincide')}
const digest=b=>createHash('sha256').update(b).digest('hex')
// Recovery has no destination parameter and never opens a remote SQL connection.
export async function restaurar96(io,r,esperado?:{payload:string,archivos:number}){
 exigir(/^piloto96\/\d+-[0-9a-f-]{36}\/$/.test(r.referencia))
 const bytes=await io.read(r.referencia+'respaldo.json')
 exigir(bytes&&digest(bytes)===r.digest)
 const {revision,payload,archivos}=JSON.parse(bytes.toString())
 if(esperado)exigir(payload===esperado.payload&&archivos.length===esperado.archivos)
 const d=JSON.parse(payload),ids=adjuntos96(d)
 exigir(revision===r.revision&&ids.length===archivos.length)
 const c=createClient({url:':memory:'})
 try{
  await c.execute('CREATE TABLE eo95_control(id INTEGER PRIMARY KEY,revision INTEGER)')
  await c.execute({sql:'INSERT INTO eo95_control VALUES(1,?)',args:[revision]})
  await c.execute('CREATE TABLE archivos_recuperados(id TEXT PRIMARY KEY, contenido BLOB NOT NULL)')
  for(const [i,x] of archivos.entries()){
   exigir(x.id===ids[i])
   const b=await io.read(r.referencia+x.id)
   exigir(b&&digest(b)===x.digest)
   await c.execute({sql:'INSERT INTO archivos_recuperados VALUES(?,?)',args:[x.id,b]})
  }
  const db=almacen96(c)
  await db.guardar94(d,null,revision,'restauración',new Date().toISOString())
  exigir((await db.leer94()).payload===payload)
  exigir(!(await c.execute('PRAGMA foreign_key_check')).rows.length)
  return await control96(c)
 }finally{c.close()}
}
