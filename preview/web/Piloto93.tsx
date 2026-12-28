import {useState,useEffect} from 'react'
import {useNavigate} from 'react-router-dom'
import {request,storage,dirtyKey} from './session81'
import {normalizarTexto} from '../../src/domain/texto'
import './piloto93.css'

const nombres={stock:'Ajustar saldo',pedido:'Crear pedido',compra:'Registrar compra',recibir:'Recibir compra',modelo:'Crear modelo',proyecto:'Crear proyecto'}
const estado=x=>({en_compra:'En compra',recibido:'Recibido',recibido_parcial:'Recepción parcial',pedido:'Solicitado',anulado:'Anulado'})[x]||x
const fecha=x=>new Date(x).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
const api=(action,body={})=>request('rc93',{action,...body})
const campos={
 modelo:[['codigo','Código'],['nombre','Nombre'],['categoria','Categoría']],
 proyecto:[['nombre','Nombre'],['cliente','Cliente'],['codigoOp','Código de OP']],
 compra:[['proveedor','Proveedor'],['precio','Precio unitario con IGV (S/)','number']]
}
export default function Piloto(){
 const navegar=useNavigate()
 const [d,D]=useState(null),[tab,T]=useState('Almacén'),[q,Q]=useState(''),[editar,F]=useState(null),[detalle,L]=useState(null)
 const [error,E]=useState(''),[busy,B]=useState(false),[msg,M]=useState(''),[bloqueo,X]=useState(false)
 async function tarea(fn){
  if(busy)return
  B(true);E('');M('')
  try{await fn()}catch(e){
   if(e.status===409)X(true)
   if([401,403].includes(e.status)){D(null);F(null);L(null)}
   E(e.status===409?'La versión cambió o la operación ya no corresponde. Actualiza y revisa las cantidades.':e.status===400?'Revisa los campos, las cantidades y la unidad del material.':e.message)
  }finally{B(false)}
 }
 async function cargar(){
  const copia=await api('leer')
  D(copia);L(null);F(null);X(false)
 }
 function entrar(){tarea(async()=>{
  if(storage.getItem(dirtyKey))throw Error('Vuelve a Equipo para sincronizar tus cambios pendientes.')
  await api('entrar')
  await cargar()
 })}
 useEffect(()=>{entrar()},[])
 const volver=()=>tarea(async()=>{try{if(d)await api('salir')}finally{navegar('/equipo')}})
 const ver=id=>tarea(async()=>{L(await api('detalle',{id}));F(null)})
 function cambiar(t){T(t);L(null);F(null);Q('');E('');M('')}
 async function enviar(e){
  e.preventDefault()
  const f=Object.fromEntries(new FormData(e.currentTarget))
  const {accion,id,color}=editar
  const cantidad=Number(f.cantidad)
  const datos=accion==='pedido'?{lineas:[{materialId:id,color,cantidad}]}:accion==='stock'?{color,cantidad}:accion==='compra'?{proveedor:{nombre:f.proveedor},precioUnitario:Number(f.precio),incluyeIgv:true,cantidad}:accion==='recibir'?{cantidad}:f
  tarea(async()=>{
   const r=await api(accion,{id,datos,rev:d.rev})
   X(true);F(null);L(null)
   M('Guardado en la versión '+r.rev+'.')
   await cargar()
   if(accion==='pedido'){T('Pedidos');Q('');L(await api('detalle',{id:r.id}))}
   if(['compra','recibir'].includes(accion))L(await api('detalle',{id:detalle.id}))
  })
 }
 const buscar=(...valores)=>normalizarTexto(valores.join(' ')).includes(normalizarTexto(q))
 const admin=d?.rol==='admin',almacen=admin||d?.rol==='almacen',pedir=almacen||d?.rol==='planta'
 const tabs=d?{'Almacén':d.materiales.length,'Pedidos':d.pedidos.length,'Modelos':d.modelos.length,'Proyectos':d.proyectos.length,'Actividad':d.historial.length}:{}
 const mats=d?.materiales.filter(m=>buscar(m.nombre,m.ubicacion,...m.stock.map(x=>x.color)))
 function boton(accion,id='',nombre='',cantidad?,color=null){
  return <button disabled={busy||bloqueo} onClick={()=>{F({accion,id,nombre,cantidad,color});E('');M('');window.scrollTo(0,0)}}>{nombres[accion]}</button>
 }
 return <div className="p93"><header><strong>Estilo Oficina <small>V9.3</small></strong><button disabled={busy} onClick={volver}>Volver al equipo</button></header>
 <main><div className="top"><div><small>ENTORNO DE PRUEBAS</small><h1>Piloto persistente</h1></div>
 {d&&<button disabled={busy} onClick={()=>tarea(cargar)}>Actualizar</button>}</div>
 <div className="info">{d?<><b>{d.usuario} · {d.rol} · Versión {d.rev}</b><span>Origen V{d.origen} · Cambios compartidos solo en el piloto</span></>:'Acceso individual · Base independiente'}</div>
 {error&&<p role="alert">{error}</p>}{msg&&<p role="status">{msg}</p>}
 {busy&&<p role="status">Consultando la réplica…</p>}
 {!d&&!busy&&<button onClick={entrar}>Volver a conectar</button>}
 {d&&<><nav>{Object.entries(tabs).map(([t,n])=><button key={t} disabled={busy} aria-pressed={tab===t} onClick={()=>cambiar(t)}>{t} <strong>{n}</strong></button>)}</nav>
 {editar?<form onSubmit={enviar}><h2>{nombres[editar.accion]}</h2><p>{editar.nombre} {editar.color}</p>
 {(campos[editar.accion]||[]).map(([name,label,type])=><label key={name}>{label}<input required type={type||'text'} name={name} step="0.01" min="0"/></label>)}
 {editar.accion==='proyecto'?<label>Norma<select name="normaAplicable"><option value="expediente">Expediente</option><option value="minedu_ebr">MINEDU EBR</option></select></label>:editar.accion!=='modelo'&&<label>{editar.accion==='stock'?'Nuevo saldo total':'Cantidad'}<input type="number" required name="cantidad" min={editar.accion==='stock'?0:0.0001} step="any" defaultValue={editar.cantidad} max={['compra','recibir'].includes(editar.accion)?editar.cantidad:undefined}/></label>}
 <footer><button disabled={busy||bloqueo} className="prim">Guardar en el piloto</button><button type="button" disabled={busy} onClick={()=>F(null)}>Cancelar</button></footer></form>:
 detalle?<><div className="top"><h2>Pedido · {estado(detalle.estado)}</h2><button onClick={()=>L(null)}>Ver pedidos</button></div>
 {detalle.lineas.map(l=><section key={l.id}><h2>{l.material} {l.color}</h2><p>{l.cantidad} {l.unidad} · Comprado {l.comprado} · Recibido {l.recibido}</p>
 {admin&&l.comprado<l.cantidad&&boton('compra',l.id,l.material,+(l.cantidad-l.comprado).toFixed(6))}
 {l.compras?.filter(k=>!k.anulada).map(k=><article key={k.id}><div><b>{k.proveedor}</b><p>{k.recibido} de {k.cantidad} recibidos · S/ {k.total.toFixed(2)}</p></div>
 {almacen&&k.recibido<k.cantidad&&boton('recibir',k.id,l.material,+(k.cantidad-k.recibido).toFixed(6))}</article>)}</section>)}</>:
 <><div className="top">{tab!=='Actividad'&&<input type="search" placeholder={'Buscar en '+tab} aria-label="Buscar" value={q} onChange={e=>Q(e.target.value)}/>}
 {admin&&tab==='Modelos'&&boton('modelo')}{admin&&tab==='Proyectos'&&boton('proyecto')}</div>
 <section>{tab==='Almacén'&&mats.flatMap(m=>(m.stock.length?m.stock:[{color:null,cantidad:null}]).map(s=><article key={JSON.stringify([m.id,s.color])}>
 <div><b>{m.nombre}</b><small>{[m.tipo,s.color,m.ubicacion].filter(Boolean).join(' · ')}</small></div><strong>{s.cantidad==null?'Sin conteo':s.cantidad+' '+(m.unidadCompra==='unidad'&&s.cantidad!==1?'unidades':m.unidadCompra)}</strong>
 <footer>{almacen&&boton('stock',m.id,m.nombre,s.cantidad??'',s.color)}{pedir&&boton('pedido',m.id,m.nombre,1,s.color)}</footer></article>))}
 {tab==='Pedidos'&&d.pedidos.filter(p=>buscar(p.id,p.solicitante,p.proyecto,p.estado)).map(p=><article key={p.id}><div><b>{p.proyecto||'Reposición'} · {p.id.slice(0,8)}</b><small>{fecha(p.creadoEn)} · {p.solicitante}</small></div><strong>{estado(p.estado)}</strong><button disabled={busy} onClick={()=>ver(p.id)}>Ver pedido</button></article>)}
 {tab==='Modelos'&&d.modelos.filter(m=>buscar(m.codigo,m.nombre)).map(m=><article key={m.id}><b>{m.codigo} · {m.nombre}</b><span>{m.categoria} · {m.versiones.length} revisiones</span></article>)}
 {tab==='Proyectos'&&d.proyectos.filter(p=>buscar(p.nombre,p.cliente,p.codigoOp)).map(p=><article key={p.id}><b>{p.codigoOp} · {p.nombre}</b><span>{p.cliente}</span></article>)}
 {tab==='Actividad'&&d.historial.map(x=><article key={x.revision}><b>V{x.revision} · {nombres[x.accion]}</b><span>{x.actor} · {fecha(x.fecha)}</span></article>)}
 <p className="vacio">Sin registros para mostrar.</p></section>
 {tab==='Actividad'&&<section><h2>Datos de la carga inicial</h2><p>Estas referencias se conservan para conciliación. Los cambios posteriores se registran en las tablas del piloto.</p>{d.anexos.map(x=><article key={x.modulo}><span>{({tools:'Herramientas',pieces:'Piezas',reservas:'Reservas',moves:'Movimientos',plant89:'Eventos de planta',cutLog:'Cortes',costs88:'Costeos',pendingLengths:'Largos pendientes',products87:'Fichas',production86:'Órdenes'})[x.modulo]}</span><b>{x.cantidad}</b></article>)}</section>}</>}</>}
 </main></div>
}
