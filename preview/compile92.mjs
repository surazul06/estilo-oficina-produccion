import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const dir='src/db/migraciones/'
const pasos=JSON.parse(readFileSync(dir+'meta/_journal.json','utf8')).entries.map(x=>readFileSync(dir+x.tag+'.sql','utf8'))
if(pasos.length!==18)throw Error('Revisar migraciones de la candidata')
const run=(...args)=>execFileSync('bun',args,{stdio:'inherit'})
run('test','preview/server/nativa115.test.ts','preview/server/retorno114.test.ts','preview/server/cierre113.test.ts','preview/server/operacion111.test.ts','preview/server/corte109.test.ts','preview/server/respaldo108.test.ts','preview/server/control108.test.ts','preview/server/ensayo106.test.ts','preview/server/piloto104.test.ts','preview/server/despacho103.test.ts','preview/server/replica92.test.ts','preview/server/pilot93.test.ts','preview/server/unified94.test.ts','preview/server/release95.test.ts','preview/server/pilot96.test.ts','preview/server/ops97.test.ts','preview/web/gestion98.test.ts','preview/server/rc99.test.ts','preview/web/puesto101.test.ts')
run('build','preview/server/index.mjs','--target=node','--outfile=api/index.mjs','--external','@libsql/client','--external','@libsql/client/web','--external','@vercel/blob','--define','MIGRACIONES_RC92='+JSON.stringify(pasos))
if(process.env.VERCEL==='1'&&process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='codex/almacen-v8-preview'){run('preview/server/install96.ts')}
