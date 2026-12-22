// Las vistas de revisión no tienen acceso a la base de equipo ni reciben claves.
export function vista112(origen,env){
 if(env.VERCEL_ENV!=='preview'||!['codex/v10-8-candidata','codex/v10-2-integracion'].includes(env.VERCEL_GIT_COMMIT_REF))throw Error('Solo para revisión')
 if(!/^https:\/\/estilo-oficina-produccion-[a-z0-9]{9}-jimenezcardenas27-5861\.vercel\.app$/.test(origen))throw Error('Revisar URL de ensayo')
 return (req,res)=>{
  const u=new URL(req.url,'https://localhost')
  const lectura=req.method==='GET'
  const estado=lectura&&(u.pathname==='/api/salud'||u.pathname==='/api'&&u.searchParams.get('op')==='status')
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Content-Type','application/json')
  res.statusCode=estado?200:lectura?401:403
  res.end(JSON.stringify(estado?{ok:true,version:'11.4',modo:'local',equipo:origen+'/#/equipo',users:false,files:false,sql:false,images:false}:{error:'Vista de revisión local'}))
 }
}

