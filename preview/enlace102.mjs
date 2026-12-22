// Esta rama no recibe secretos ni inicia una segunda API de inventario.
import {readFileSync,writeFileSync} from 'node:fs'
if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='codex/v10-2-integracion')throw Error('Solo para integración en Preview')
if(process.argv[2]==='preparar'){
  writeFileSync('api/index.mjs','export default function disabled(req,res){res.writeHead(403).end()}\n')
}else if(process.argv[2]==='enlazar'){
  const destino='https://estilo-oficina-produccion-1qjfxc6t2-jimenezcardenas27-5861.vercel.app/#/'
  const html=readFileSync('dist/index.html','utf8')
  if(!html.includes('V10.6 de prueba'))throw Error('Verificar base visual')
  // Conservar el origen del piloto, sus sesiones y su almacenamiento. No copiar parámetros.
  const rutas={'/':'equipo','/proyectos':'proyectos','/almacen':'almacen','/modelos':'productos','/pedidos':'compras','/inicio':'inicio'}
  writeFileSync('dist/index.html',`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Estilo Oficina · Acceso V10.6</title><script>const rutas=new Map(Object.entries(${JSON.stringify(rutas)}));location.replace('${destino}'+(rutas.get(location.pathname)||'equipo'))</script></head><body><a href="${destino}equipo">Abrir Estilo Oficina V10.6</a></body></html>`)
}else throw Error('Paso no reconocido')
