import {Connection,Team} from './Team'
import {team} from './session81'
import {Shelf} from "./WarehouseTools"
import {createRoot} from 'react-dom/client'
import {useEffect,useState} from 'react'
import {HashRouter,Routes,Route,Link,useParams,useLocation,useNavigate} from 'react-router-dom'
import {Materiales} from '../../src/web/pages/Materiales'
import {Supply,Board,Order,Request,Suppliers,Prices,Finance,PurchasePrint} from './Supply85'
import {Facturas} from '../../src/web/pages/Facturas'
import {api,db,totals,key} from './api'
import {rol} from './sesion'
import {puede} from '../../src/domain/permisos'
import {estadoStock} from '../../src/domain/semaforo-stock'
import {parsearCsvMateriales} from '../../src/domain/csv-materiales'
import {analizarCargaStock} from '../../src/domain/carga-stock'
import './theme.css'
import './v82.css'
import './v83.css'
import './v84.css'
import './v85.css'
import './v86.css'
import './v87.css'
import './v88.css'
import './v89.css'
import {Plant} from './Plant89'
import {Catalog} from './Catalog87'
import {Factory} from './Factory86'
import {Navigate} from 'react-router-dom'
function CSV(){
 const [catalog,mode]=useState(false)
 const [value,set]=useState('material;cantidad;color;unidad;ubicacion\nBisagra cangrejo 35 mm;90;;unidad;Estante C'),[err,error]=useState('')
 const parsed=catalog?parsearCsvMateriales(value):null
 const {filas,errorGeneral}=!catalog?analizarCargaStock(value,db().mats):{filas:parsed.validos.map((x,i)=>({fila:i+2,material:x.nombre,accion:'crea',mensaje:'Nuevo · '+x.unidadCompra})),errorGeneral:parsed.errores.map(x=>'Fila '+x.fila+' · '+x.mensaje).join(' / ')}
 const n=filas.filter(x=>['crea','actualiza'].includes(x.accion)).length
 return <div className="box"><Link to="/almacen">← Almacén</Link><h1>Importar CSV</h1><select className="border p-2 rounded-md" aria-label="Tipo de carga" onChange={e=>{const b=e.target.value==='catalog';mode(b);error('');set(b?'nombre,tipo,unidadCompra,unidadConsumo,factorConversion,ubicacion\nPerno M6,accesorio,unidad,unidad,1,C-06':'material;cantidad;color;unidad;ubicacion\nBisagra cangrejo 35 mm;90;;unidad;Estante C')}}><option value="stock">Conteo de stock</option><option value="catalog">Catálogo de materiales</option></select>{catalog?<p>Se crearán los materiales válidos. El nombre debe ser único.</p>:<p>Pega las filas o abre un CSV. Se reemplaza la cantidad de cada material y color reconocido. Los demás se conservan.</p>}
 <input type="file" accept=".csv,.txt" onChange={async e=>{let f=e.target.files[0];if(f)set(await f.text())}}/>
 <textarea aria-label="Conteo CSV" className="w-full p-3 border rounded-lg" rows={4} value={value} onChange={e=>set(e.target.value)}/>
 <p role="alert">{errorGeneral||err}</p>
 {filas.map((x,i)=><div key={i}>{x.material} · {x.antes??'—'} → {x.cantidad} · {x.mensaje||x.accion.replaceAll('_',' ')}</div>)}
 <button className="bg-blue-600 text-white px-4 py-2 rounded-md" disabled={!n} onClick={async()=>{try{await api(catalog?'/api/materiales/importar':'/api/stock/carga',{method:'POST',body:value});set('');error('Importación guardada. Vuelve a Almacén para revisar el inventario.')}catch(e){error(e.message)}}}>Aplicar {n} cambios</button></div>
}
import {Warehouse} from './Stockroom'
function Module(){
 const {pathname}=useLocation(), [revision,update]=useState(0),nav=useNavigate()
 useEffect(()=>{window.scrollTo(0,0);},[pathname])
 useEffect(()=>{const saved=e=>{update(x=>x+1);notice(team&&(e.detail==='Cambios guardados localmente'||e.detail?.startsWith('Excel leído'))?'':e.detail)};const sync=e=>{if(e.key==key)location.reload()};window.addEventListener('saved',saved);window.addEventListener('storage',sync);return()=>{window.removeEventListener('saved',saved);window.removeEventListener('storage',sync)}},[])
 const [msg,notice]=useState('')
 useEffect(()=>{const t=setTimeout(()=>notice(''),3600);return()=>clearTimeout(t)},[msg])
 const [remote,received]=useState(0)
 useEffect(()=>{const update=()=>received(n=>n+1);window.addEventListener('received',update);return()=>window.removeEventListener('received',update)},[])
 const data=db()
 return <><header className="bar8"><Link to="/almacen"><b>Estilo Oficina</b> / V8.9</Link>
 <Link to="/almacen">Almacén</Link><Link to="/edicion">Edición rápida</Link><Link to="/pedidos">Compras</Link><Link to="/productos">Productos</Link><Link to="/produccion">Producción</Link><Link to="/planta">Planta</Link>
 <Link to="/equipo">{team?'Mi sesión':'Entrar al equipo'}</Link></header>
 <Connection sample={data.sample}/>
 {msg&&<div className="toast8" role="status">{msg}</div>}
 <Routes key={pathname+remote}><Route path="/equipo" element={<Team/>}/><Route path="/edicion" element={<Materiales local/>}/><Route path="*" element={<Navigate to="/almacen" replace/>}/>
 <Route path="/almacen/*" element={<Shelf><Warehouse/></Shelf>}/><Route path="/almacen/csv" element={puede(rol,'stock.editar')?<CSV/>:<Warehouse/>}/>
 <Route path="/productos/:id?/:mode?" element={<Catalog/>}/>
 <Route path="/planta/:id?" element={<Plant/>}/>
 <Route path="/produccion/:id?" element={<Factory/>}/>
 <Route element={<Supply/>}>
 <Route path="/compras" element={<Board/>}/><Route path="/pedidos" element={<Board/>}/>
 <Route path="/pedidos/nuevo/:mid" element={<Request/>}/><Route path="/pedidos/nuevo" element={<Request/>}/><Route path="/pedidos/:id" element={<Order/>}/>
 <Route path="/compras/pendientes" element={<Board/>}/><Route path="/proveedores" element={<Suppliers/>}/><Route path="/compras/precios" element={<Prices/>}/><Route path="/materiales/:id/precios" element={<Prices/>}/><Route path="/facturas" element={<Facturas/>}/><Route path="/resumen" element={<Finance/>}/>
 <Route path="/compras/orden/:id" element={<PurchasePrint/>}/>
 </Route></Routes></>
}
createRoot(document.getElementById('root')).render(<HashRouter><Module/></HashRouter>)
