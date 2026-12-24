// Compilación del piloto con recursos propios (producción y ensayo): empaqueta el servidor y prepara la base si está vacía.
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {propia} from './server/entorno.mjs'
if(!propia(process.env))throw Error('La producción del piloto no está encendida')
const dir='src/db/migraciones/'
const pasos=JSON.parse(readFileSync(dir+'meta/_journal.json','utf8')).entries.map(x=>readFileSync(dir+x.tag+'.sql','utf8'))
const run=(...args)=>execFileSync('bun',args,{stdio:'inherit'})
run('build','preview/server/index.mjs','--target=node','--outfile=api/index.mjs','--external','@libsql/client','--external','@libsql/client/web','--external','@vercel/blob','--define','MIGRACIONES_RC92='+JSON.stringify(pasos))
run('preview/server/instalar-produccion.ts')
