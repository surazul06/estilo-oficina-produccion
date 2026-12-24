import {Gerencia} from './Gerencia98'
import {Seguimiento} from './Seguimiento97'
import {Connection,Team} from './Team'
import {team} from './session81'
import {Proyectos,Actividad} from './Gestion94'
const Piloto=lazy(()=>import("./Control100"))
const Shelf=lazy(()=>import('./WarehouseTools').then(m=>({default:m.Shelf})))
import {createRoot} from 'react-dom/client'
import {useEffect,useMemo,useState,lazy,Suspense} from 'react'
import {HashRouter,Routes,Route,Link,useParams,useLocation,useNavigate} from 'react-router-dom'
const Materiales=lazy(()=>import('../../src/web/pages/Materiales').then(m=>({default:m.Materiales})))
const Supply=lazy(()=>import('./Supply85').then(m=>({default:m.Supply})))
const Board=lazy(()=>import('./Supply85').then(m=>({default:m.Board})))
const Order=lazy(()=>import('./Supply85').then(m=>({default:m.Order})))
const Request=lazy(()=>import('./Supply85').then(m=>({default:m.Request})))
const Suppliers=lazy(()=>import('./Supply85').then(m=>({default:m.Suppliers})))
const Prices=lazy(()=>import('./Supply85').then(m=>({default:m.Prices})))
const Finance=lazy(()=>import('./Supply85').then(m=>({default:m.Finance})))
const PurchasePrint=lazy(()=>import('./Supply85').then(m=>({default:m.PurchasePrint})))
const Modelos=lazy(()=>import('../../src/web/pages/Modelos').then(m=>({default:m.Modelos})))
const Modelo=lazy(()=>import('../../src/web/pages/Modelo').then(m=>({default:m.Modelo})))
const Checklists=lazy(()=>import('../../src/web/pages/Checklists').then(m=>({default:m.Checklists})))
const DProyectos=lazy(()=>import('../../src/web/pages/Proyectos').then(m=>({default:m.Proyectos})))
const DProyecto=lazy(()=>import('../../src/web/pages/Proyecto').then(m=>({default:m.Proyecto})))
const DItem=lazy(()=>import('../../src/web/pages/Item').then(m=>({default:m.Item})))
const DDespiece=lazy(()=>import('../../src/web/pages/Despiece').then(m=>({default:m.Despiece})))
const DRequerimiento=lazy(()=>import('../../src/web/pages/Requerimiento').then(m=>({default:m.Requerimiento})))
const DOptimizacion=lazy(()=>import('../../src/web/pages/Optimizacion').then(m=>({default:m.Optimizacion})))
const DTrabajoArea=lazy(()=>import('../../src/web/pages/TrabajoArea').then(m=>({default:m.TrabajoArea})))
const DEtiquetas=lazy(()=>import('../../src/web/pages/Etiquetas').then(m=>({default:m.Etiquetas})))
const Facturas=lazy(()=>import('../../src/web/pages/Facturas').then(m=>({default:m.Facturas})))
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
import './v90.css'
import {Shell,Overview,Audit} from './Hub90'
const Plant=lazy(()=>import('./Plant89').then(m=>({default:m.Plant})))
const Catalog=lazy(()=>import('./Catalog87').then(m=>({default:m.Catalog})))
const Factory=lazy(()=>import('./Factory86').then(m=>({default:m.Factory})))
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
const Warehouse=lazy(()=>import('./Stockroom').then(m=>({default:m.Warehouse})))
function Module(){
 const {pathname}=useLocation(), [revision,update]=useState(0),nav=useNavigate()
 useEffect(()=>{window.scrollTo(0,0);},[pathname])
 useEffect(()=>{const saved=e=>{update(x=>x+1);notice(team&&(e.detail==='Cambios guardados localmente'||e.detail?.startsWith('Excel leído'))?'':e.detail)};const sync=e=>{if(e.key==key)location.reload()};window.addEventListener('saved',saved);window.addEventListener('storage',sync);return()=>{window.removeEventListener('saved',saved);window.removeEventListener('storage',sync)}},[])
 const [msg,notice]=useState('')
 useEffect(()=>{const t=setTimeout(()=>notice(''),3600);return()=>clearTimeout(t)},[msg])
 const [remote,received]=useState(0)
 useEffect(()=>{const update=()=>received(n=>n+1);window.addEventListener('received',update);return()=>window.removeEventListener('received',update)},[])
 const data=useMemo(()=>db(),[revision,remote,pathname])
 return <><Shell data={data}/>
 <Connection sample={data.sample}/>
 {msg&&<div className="toast8" role="status">{msg}</div>}
 <Suspense fallback={<p className="box" role="status">Cargando módulo…</p>}><Routes key={pathname+remote}><Route path="/piloto" element={<Piloto/>}/><Route path="/proyectos" element={<Proyectos/>}/><Route path="/gantt" element={<Gerencia vista="gantt"/>}/><Route path="/rentabilidad" element={<Gerencia vista="rentabilidad"/>}/><Route path="/gerencia" element={<Gerencia vista="gerencia"/>}/><Route path="/alertas" element={<Gerencia vista="alertas"/>}/><Route path="/traza" element={<Gerencia vista="traza"/>}/><Route path="/seguimiento" element={<Seguimiento/>}/><Route path="/actividad" element={<Actividad/>}/><Route path="/inicio" element={<Overview/>}/><Route path="/revision" element={<Audit/>}/><Route path="/equipo" element={<Team/>}/><Route path="/edicion" element={puede(rol,"stock.editar")?<Materiales local/>:<Navigate to="/inicio" replace/>}/><Route path="*" element={<Navigate to="/inicio" replace/>}/>
 <Route path="/almacen/*" element={<Shelf><Warehouse/></Shelf>}/><Route path="/almacen/csv" element={puede(rol,'stock.editar')?<CSV/>:<Warehouse/>}/>
 <Route path="/productos/:id?/:mode?" element={<Catalog/>}/>
 <Route path="/planta/:id?" element={<Plant/>}/>
 <Route path="/produccion/:id?" element={<Factory/>}/>
 <Route path="/modelos" element={<Modelos/>}/><Route path="/modelos/:id" element={<Modelo/>}/><Route path="/checklists" element={<Checklists/>}/><Route path="/diseno" element={<DProyectos/>}/><Route path="/proyectos/:id" element={<DProyecto/>}/><Route path="/proyectos/:id/items/:itemId" element={<DItem/>}/><Route path="/proyectos/:id/items/:itemId/despiece" element={<DDespiece/>}/><Route path="/proyectos/:id/requerimiento" element={<DRequerimiento/>}/><Route path="/proyectos/:id/optimizacion" element={<DOptimizacion/>}/><Route path="/proyectos/:id/trabajo" element={<DTrabajoArea/>}/><Route path="/proyectos/:id/etiquetas" element={<DEtiquetas/>}/>
 <Route element={<Supply/>}>
 <Route path="/compras" element={<Board/>}/><Route path="/pedidos" element={<Board/>}/>
 <Route path="/pedidos/nuevo/:mid" element={<Request/>}/><Route path="/pedidos/nuevo" element={<Request/>}/><Route path="/pedidos/:id" element={<Order/>}/>
 <Route path="/compras/pendientes" element={<Board/>}/><Route path="/proveedores" element={<Suppliers/>}/><Route path="/compras/precios" element={<Prices/>}/><Route path="/materiales/:id/precios" element={<Prices/>}/><Route path="/facturas" element={<Facturas/>}/><Route path="/resumen" element={<Finance/>}/>
 <Route path="/compras/orden/:id" element={<PurchasePrint/>}/>
 </Route></Routes></Suspense></>
}
createRoot(document.getElementById('root')).render(<HashRouter><Module/></HashRouter>)
