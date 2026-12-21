// Solo para la rama de evaluación. Nunca reutiliza el cliente remoto.
import {writeFileSync,readFileSync} from "node:fs";
import {crearApp} from "../src/api/app";
import {depsDePrueba} from "../src/api/prueba";
import {proyectoConItems} from "../src/web/fixturas";
import {ESTACIONES} from "../src/domain/estaciones";
import {stock,material,proyecto,itemProyecto,avanceEstacion,pedido,lineaPedido,proveedor,compra,recepcion} from "../src/db/schema";

if(process.env.VERCEL_ENV!=="preview" || process.env.VERCEL_GIT_COMMIT_REF!=="codex/v10-2-integracion") throw Error("Solo para la integración V10.2 en Preview");
const deps=await depsDePrueba({resolverUsuario:async()=>null,config:{liberacionActiva:false,diasStockVigente:30,accesoAbierto:true}});
const db=deps.db;
const f=await proyectoConItems(deps,{entregaEnDias:8});
const [otro]=await db.insert(material).values({nombre:"Tubo ovalado de aluminio · 1 mm × 3 m",tipo:"tubo",unidadCompra:"barra",unidadConsumo:"m",factorConversion:3}).returning();
await db.insert(stock).values([{materialId:f.mel,cantidad:16,color:"Haya"},{materialId:f.reg,cantidad:0,color:"Negro"},{materialId:otro.id,cantidad:12,color:"Natural"}]);
const ids=[f.proyectoId],items=[f.aprobado,f.porRevisar];
for(const [n,nombre,unidades,dias] of [[1,"Biblioteca escolar",null,12],[2,"Aulas de primaria",6,-2],[3,"Sala de docentes",10,3]]){
 const [p]=await db.insert(proyecto).values({codigoOp:"DEMO-0"+n,nombre,cliente:"Colegio de ejemplo "+n,normaAplicable:"minedu_ebr",fechaDespacho:new Date(Date.now()+dias*86400000)}).returning();
 ids.push(p.id);
 const [it]=await db.insert(itemProyecto).values({proyectoId:p.id,descripcion:"Mesa CPU",cantidad:10,versionModeloId:f.versionId,versionCongeladaId:unidades?f.versionId:null,estado:unidades?"aprobado_tecnico":"por_revisar",colores:{melamina:"Haya",metal:"Negro",regaton:"Negro"}}).returning();
 items.push(it.id);
 if(unidades)for(const area of ["melamina","metal"])await db.insert(avanceEstacion).values(ESTACIONES[area].map(estacion=>({itemId:it.id,area,estacion,terminadas:unidades})));
}
const [prov]=await db.insert(proveedor).values({nombre:"Proveedor de prueba",nombreNormalizado:"proveedor de prueba"}).returning();
const pedidos=[];
for(const [i,recibido] of [null,0,4,10].entries()){
 const [p]=await db.insert(pedido).values({solicitadoPor:"usuario-almacen",rolSolicitante:"almacen",proyectoId:ids[i]}).returning();
 pedidos.push(p.id);
 const [l]=await db.insert(lineaPedido).values({pedidoId:p.id,materialId:f.reg,cantidad:10}).returning();
 if(recibido===null)continue;
 const [oc]=await db.insert(compra).values({lineaId:l.id,proveedorId:prov.id,cantidad:10,precioUnitario:2,incluyeIgv:true,registradoPor:"usuario-compras"}).returning();
 if(recibido)await db.insert(recepcion).values({compraId:oc.id,cantidad:recibido,registradoPor:"usuario-almacen"});
}
const app=crearApp(deps);
const rutas=["yo","salud","materiales","pendientes","modelos","modelos/"+f.modeloId,"versiones/"+f.versionId,"proyectos","proyectos?estado=archivado","pedidos",...pedidos.map(id=>"pedidos/"+id),
 ...ids.flatMap(id=>["","/avance","/resumen","/requerimiento","/optimizacion","/trabajo?area=melamina","/trabajo?area=metal","/compras","/etiquetas"].map(s=>"proyectos/"+id+s)),
 ...items.flatMap(id=>["","/despachos","/historial"].map(s=>"items/"+id+s)),"checklists/minedu_ebr"];
const datos={};
for(const ruta of rutas){
 const r=await app.request("/api/"+ruta);
 if(!r.ok&&r.status!==403)throw Error("Revisar "+ruta+" "+r.status);
 datos[ruta]=[r.status,await r.json()];
}
if(datos.yo[1].rol!=="visor")throw Error("Revisar sesión de ejemplo");
console.log("Ensayo V10.2",Object.keys(datos).length,"rutas",ids.map(id=>datos["proyectos/"+id+"/avance"][1].general.porcentaje));
const handler=`const datos=new Map(Object.entries(${JSON.stringify(datos)}));
export default function atender(req,res){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Content-Type','application/json');
 const u=new URL(req.url,'https://localhost');
 const ruta=u.pathname.slice(5)+u.search;
 const seguro=process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='codex/v10-2-integracion'&&req.method==='GET'&&u.pathname.startsWith('/api/');
 const [code,data]=seguro?(datos.get(ruta)||[404,{error:'Ruta sin datos de ejemplo'}]):[403,{error:'Ensayo de solo lectura'}];
 res.writeHead(code).end(JSON.stringify(data));
}`;
writeFileSync("api/index.mjs",handler);
const html=readFileSync("dist/index.html","utf8").replace("<title>Estilo Oficina</title>","<title>Estilo Oficina · V10.2</title>").replace("<body>",`<body><style>.eo-app>header>div>div button{display:none!important}</style><div style="background:#ffedda;color:#773509;font-size:13px;text-align:center;padding:8px;font-weight:600">V10.2 · Integración · Datos de ejemplo · Solo lectura</div><script>if(location.pathname==='/entrar')location.replace('/')</script>`);
writeFileSync("dist/index.html",html);
