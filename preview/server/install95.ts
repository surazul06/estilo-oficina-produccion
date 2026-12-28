import {createClient} from '@libsql/client/web'
import {allowed,settings} from './service.mjs'
import {instalar95} from './release95'
const env=process.env
if(!allowed(env)||!settings(env).sql)throw Error('Solo se admite la rama de prueba')
const c=createClient({url:env.V81_TURSO_URL!,authToken:env.V81_TURSO_TOKEN})
try{
 const r=await instalar95(env,c)
 console.log('V9.5 · copia verificada',r.revision,r.conteo.material,r.conteo.stock,r.extras.Herramientas,r.movimientos,r.diferencias,r.rutas,r.reversion)
}catch(e){
 console.error('Inicialización V9.5 detenida',e.status||e.code||'sin código',e.statementIndex)
 process.exitCode=1
}finally{c.close()}
