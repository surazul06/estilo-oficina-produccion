import {ensayar} from './replica92'
import {readFileSync} from 'node:fs'
declare const MIGRACIONES_RC92:string[]
export function migraciones(){
 const dir='src/db/migraciones/'
 if(typeof MIGRACIONES_RC92!=='undefined')return MIGRACIONES_RC92
 const diario=JSON.parse(readFileSync(dir+'meta/_journal.json','utf8'))
 return diario.entries.map(x=>readFileSync(dir+x.tag+'.sql','utf8'))
}
// No remote client or connection string is accepted.
export async function ejecutar92(datos,exportar?){
 const pasos=migraciones()
 if(pasos.length!==19)throw Error('Revisar la versión del esquema')
 let cliente
 try{
  const {createClient}=await import('@libsql/client')
  cliente=createClient({url:':memory:'})
 }catch{
  // Some serverless runtimes do not package native libSQL.
  return alternativa92(datos,pasos,exportar)
 }
 try{
  for(const paso of pasos)await cliente.executeMultiple(paso)
  await cliente.execute('PRAGMA foreign_keys=ON')
  return {...await ensayar({$client:cliente},datos,exportar),motor:'libSQL',migraciones:pasos.length}
 }finally{cliente.close()}
}
export async function alternativa92(datos,pasos=migraciones(),exportar?){
 const {DatabaseSync}=process.getBuiltinModule('node:sqlite')
 const db=new DatabaseSync(':memory:')
 try{
  for(const paso of pasos)db.exec(paso)
  db.exec('PRAGMA foreign_keys=ON')
  const cliente={
   async execute({sql,args}){
    const stmt=db.prepare(sql)
    stmt.setReturnArrays(true)
    const filas=stmt.all(...args),cols=stmt.columns()
    for(const fila of filas)cols.forEach(({name},i)=>fila[name]=fila[i])
    return {rows:filas}
   },
   async transaction(){db.exec('BEGIN');return cliente},
   async rollback(){db.exec('ROLLBACK')}
  }
  return {...await ensayar({$client:cliente},datos,exportar),motor:'SQLite',migraciones:pasos.length}
 }finally{db.close()}
}
