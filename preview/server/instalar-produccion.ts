// Deja lista una base nueva y vacía para el piloto. Si ya está instalada no cambia nada.
import {createClient} from '@libsql/client/web'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {almacen96} from './pilot96'
import {aislar115} from './piloto100.mjs'
import {migraciones} from './runtime92'
import {settings} from './service.mjs'
import {propia,ensayo,normalizar} from './entorno.mjs'

const vacio={sample:false,mats:[],orders:[],docs:[],imports:[],pieces:[],moves:[],tools:[],pendingLengths:[],cutLog:[]}
const marca='eo_produccion'

export async function instalarNueva(c,ahora=new Date().toISOString()){
 const existentes=(await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_libsql%'")).rows.map(r=>r.name)
 if(existentes.includes(marca))return 'existente'
 // Nunca escribir sobre una base con datos: ni la de la app oficial ni una instalación a medias.
 if(existentes.length)throw Error('La base no está vacía: usa una base nueva para producción')
 for(const paso of migraciones())await c.migrate(paso.split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))
 await c.batch([readFileSync('preview/server/schema.sql','utf8').trim().replace(/;$/,''),
  'CREATE TABLE eo93_control(id INTEGER PRIMARY KEY CHECK(id=1),origen INTEGER NOT NULL,revision INTEGER NOT NULL,secret TEXT NOT NULL,fecha TEXT NOT NULL)',
  {sql:'INSERT INTO eo93_control VALUES(1,1,0,?,?)',args:[randomBytes(48).toString('base64url'),ahora]}],'write')
 const aislada=aislar115(c)
 await aislada.execute('CREATE TABLE eo95_control(id INTEGER PRIMARY KEY,revision INTEGER)')
 await aislada.execute('INSERT INTO eo95_control VALUES(1,1)')
 await almacen96(aislada).guardar94(structuredClone(vacio),null,1,'instalación',ahora)
 await c.execute('CREATE TABLE '+marca+'(fecha TEXT NOT NULL)')
 await c.execute({sql:'INSERT INTO '+marca+' VALUES(?)',args:[ahora]})
 return 'creada'
}

if(import.meta.main){
 const e=normalizar(process.env)
 if(!propia(e)||!settings(e).sql||!settings(e).files||!settings(e).users.length||!/^[a-f0-9]{64}$/.test(e.EO113_BACKUP_KEY||'')){
  console.error('Faltan variables del piloto (base, archivos, usuarios o clave de respaldo)')
  // El ensayo se publica igual, sin datos, hasta que estén las variables. Producción se detiene.
  process.exit(ensayo(e)?0:1)
 }
 const c=createClient({url:e.V81_TURSO_URL!,authToken:e.V81_TURSO_TOKEN})
 try{console.log('Piloto en producción · base',await instalarNueva(c))}
 catch(err){console.error('Instalación detenida:',err.message);process.exitCode=1}
 finally{c.close()}
}
