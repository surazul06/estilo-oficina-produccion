import {test,expect} from 'bun:test'
import {crearDbMemoria} from '../../src/db/cliente'
import {ensayar} from './replica92'
const base={mats:[{id:'m',nombre:'Blanco',tipo:'melamina',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{cantidad:2,actualizadoEn:'2026-12-21'}]}],orders:[],tools:[],sample:false}
test('RC · las migraciones, restricciones, rutas y reversión se prueban en libSQL oficial',async()=>{
 const db=await crearDbMemoria()
 try{
 const data={...base,products87:[{id:'p',sku:'M1',versions:[{rev:1,base:1,name:'Mesa',family:'Oficina',lines:[{mid:'m',qty:1}]}]}],production86:[{id:'o',code:'OP',product:'Mesa',project:'P',bom87:{productId:'p',rev:1,units:2},lines:[{mid:'m',qty:2}]}]}
 const a=await ensayar(db,data)
 expect(a.rutas).toEqual([1,1,1,0])
 expect(a.conteo.stock).toBe(1)
 expect(a.conteo.pieza).toBe(1)
 expect(a.reversion).toBe(true)
 expect(await ensayar(db,data)).toEqual(a)
 expect((await db.$client.execute('select * from stock')).rows).toHaveLength(0)
 }finally{db.$client.close()}
})
test('RC · una referencia de material rota no deja escrituras parciales',async()=>{
 const db=await crearDbMemoria()
 try{
 await expect(ensayar(db,{...base,orders:[{id:'a',lineas:[{id:'l',materialId:'falta',cantidad:1}]}]})).rejects.toThrow()
 expect((await db.$client.execute('select * from material')).rows).toHaveLength(0)
 }finally{db.$client.close()}
})
test('RC · las planchas fraccionarias son rechazadas por el servicio oficial de stock',async()=>{
 const db=await crearDbMemoria()
 try{
 const d=structuredClone(base)
 d.mats[0].stock[0].cantidad=1.5
 await expect(ensayar(db,d)).rejects.toThrow()
 }finally{db.$client.close()}
})
test('RC · las extensiones quedan aisladas y no se pierden durante la validación',async()=>{
 const db=await crearDbMemoria()
 try{
 const r=await ensayar(db,{...base,tools:[{id:'H1'}],reservas:[{mid:'m',qty:1}]})
 expect(r.extensiones).toBeGreaterThanOrEqual(2)
 expect((await db.$client.execute("SELECT name FROM sqlite_temp_master WHERE name='rc_detalle'")).rows).toHaveLength(0)
 }finally{db.$client.close()}
})
test('RC · Better Auth verifica la sesión y el rol en una base vacía',async()=>{
 const {crearAuth,crearUsuarioInvitado,resolverUsuarioDeAuth}=await import('../../src/api/auth')
 const {crearApp}=await import('../../src/api/app')
 const db=await crearDbMemoria()
 try{
 const opciones={secret:crypto.randomUUID()+crypto.randomUUID(),baseURL:'http://localhost'}
 const correo='prueba-rc@example.com',clave=crypto.randomUUID()
 await crearUsuarioInvitado(db,{nombre:'Piloto',correo,clave,rol:'planta'},opciones)
 const auth=crearAuth(db,opciones)
 const app=crearApp({db,autenticacion:auth,config:{liberacionActiva:false,diasStockVigente:30},almacen:{} as any,resolverUsuario:resolverUsuarioDeAuth(auth)})
 expect((await app.request('/api/materiales')).status).toBe(401)
 const login=await auth.api.signInEmail({body:{email:correo,password:clave},asResponse:true})
 const cookie=login.headers.get('set-cookie')!.split(';')[0]
 const yo=await app.request('/api/yo',{headers:{cookie}})
 expect((await yo.json()).rol).toBe('planta')
 expect((await app.request('/api/materiales',{headers:{cookie}})).status).toBe(200)
 expect((await app.request('/api/materiales',{method:'POST',headers:{cookie}})).status).toBe(403)
 }finally{db.$client.close()}
})
test('RC · producción, estación, pago y comprobante conservan sus vínculos',async()=>{
 const db=await crearDbMemoria()
 const e={at:'2026-12-21T15:00:00Z',by:'rc',op:'op'}
 const compra={id:'k',proveedor:'Piloto',cantidad:1,precioUnitario:100,incluyeIgv:true,fecha:e.at,
  recepciones:[{id:'r',cantidad:1,fecha:e.at}],pagos:[{id:'p',monto:100,medio:'transferencia',fecha:e.at}]}
 const d={...base,orders:[{id:'oc',productionId:'op',lineas:[{id:'l',materialId:'m',cantidad:1,compras:[compra]}]}],
  docs:[{id:'f',tipo:'factura',numero:'A-01',monto:100,fecha:e.at,estado:'pendiente',proveedor:'Piloto',compraIds:['k']}],
  production86:[{id:'op',code:'OP1',project:'Piloto',product:'Mesa',lines:[{mid:'m',qty:1}]}],
  plant89:[{...e,id:'t',kind:'plan',station:'Corte',worker:'Operario',date:'2026-12-21',start:480,duration:60,target:1},
  {...e,id:'s',kind:'start',task:'t'},{...e,id:'fin',kind:'log',task:'t',units:1,minutes:60,machineMinutes:0}]}
 try{
 const r=await ensayar(db,d)
 expect(r.conteo).toMatchObject({avance_estacion:1,compra:1,recepcion:1,pago:1,comprobante:1,comprobante_compra:1})
 expect(r.reversion).toBe(true)
 }finally{db.$client.close()}
})

import {conciliar102} from './conciliar102'
test('V10.2 · concilia cantidades por línea, anulaciones y estado de la API oficial',()=>{
 const compras=[{cantidad:10,recepciones:[{cantidad:4},{cantidad:6,anulada:true}]},{cantidad:9,anulada:true,recepciones:[{cantidad:9}]}]
 const pedidos=[{id:'p',lineas:[{id:'l',materialId:'m',cantidad:10,compras}]}]
 const api=[{id:'p',estado:'recibido_parcial'}]
 const fila={pedido:'p',linea:'l',material:'m',cantidad:10,comprado:10,recibido:4}
 expect(conciliar102(pedidos,api,[fila])).toBe(1)
 for(const cambio of [{cantidad:11},{comprado:9},{recibido:3},{material:'otro'}])
  expect(()=>conciliar102(pedidos,api,[{...fila,...cambio}])).toThrow()
 expect(()=>conciliar102(pedidos,api,[])).toThrow()
 expect(()=>conciliar102(pedidos,[{id:'p',estado:'recibido'}],[fila])).toThrow()
 expect(conciliar102([{...pedidos[0],cancelado:true}],[{id:'p',estado:'anulado'}],[fila])).toBe(1)
})

test('V10.3 · la API oficial devuelve despachos vigentes y anulados de la OP',async()=>{
 const db=await crearDbMemoria()
 try{
  const e={op:'op',at:'2026-12-21T16:00:00Z',by:'almacen',cantidad:1,documento:'G-1'}
  const d={...base,production86:[{id:'op',code:'OP1',project:'Piloto',product:'Mesa',lines:[{mid:'m',qty:1}]}],
   despachos103:[{...e,id:'a'},{id:'b',op:'op',anula:'a',motivo:'Corrección',by:'admin',at:e.at},{...e,id:'c'}]}
  expect((await ensayar(db,d)).conteo.despacho).toBe(2)
 }finally{db.$client.close()}
})
