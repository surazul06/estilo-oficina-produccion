import {test,expect} from 'bun:test'
import {crearDbMemoria} from '../../src/db/cliente'
import {aplicacionDiseno116,atender116,sincronizar116,cabeceras116} from './diseno116'

const pedir=(app,m,ruta,cuerpo?)=>atender116(app,m,new URL('https://x/api/diseno/'+ruta),cuerpo)

test('V11.6 · el diseño oficial responde con la identidad del piloto y guarda el checklist',async()=>{
 const db=await crearDbMemoria()
 const app=aplicacionDiseno116(db,{id:'ana',area:'admin'})
 expect(await (await pedir(app,'GET','yo')).json()).toEqual({id:'ana',rol:'admin'})
 const r=await pedir(app,'PUT','checklists/minedu_ebr',{puntos:[{texto:'Altura según nivel'}]})
 expect(r.status).toBe(200)
 const lista=await (await pedir(app,'GET','checklists/minedu_ebr')).json()
 expect(lista).toMatchObject({norma:'minedu_ebr',version:1})
 expect(lista.puntos.map(p=>p.texto)).toEqual(['Altura según nivel'])
})

test('V11.6 · sin sesión no entra, y el inventario y las compras no pasan por aquí',async()=>{
 const db=await crearDbMemoria()
 expect((await pedir(aplicacionDiseno116(db,null),'GET','modelos')).status).toBe(401)
 const app=aplicacionDiseno116(db,{id:'ana',area:'admin'})
 for(const ruta of ['pedidos','stock','archivos/x','pendientes'])expect((await pedir(app,'GET',ruta)).status).toBe(403)
 expect((await pedir(app,'TRACE','modelos')).status).toBe(403)
})

test('V11.6 · una persona de consulta solo lee',async()=>{
 const db=await crearDbMemoria()
 const app=aplicacionDiseno116(db,{id:'luz',area:'consulta'})
 expect((await pedir(app,'GET','modelos')).status).toBe(200)
 expect((await pedir(app,'PUT','checklists/minedu_ebr',{puntos:[{texto:'x'}]})).status).toBe(403)
})

test('V11.6 · los materiales del piloto se copian al diseño oficial sin duplicar y los saldos se reemplazan',async()=>{
 const db=await crearDbMemoria()
 const mats=[{id:'m1',nombre:'Melamina 18 mm',tipo:'melamina',unidadCompra:'plancha',stock:[{color:'blanco',cantidad:5}]},{id:'m2',nombre:'Tubo oval',tipo:'tubo',unidadCompra:'m',stock:[]}]
 expect(await sincronizar116(db,mats)).toBe(2)
 mats[0].stock=[{color:'blanco',cantidad:3},{color:'negro',cantidad:1}]
 mats[0].nombre='Melamina 18 mm blanca'
 await sincronizar116(db,mats)
 const app=aplicacionDiseno116(db,{id:'ana',area:'admin'})
 const lista=await (await pedir(app,'GET','materiales')).json()
 expect(lista.map(m=>m.nombre).sort()).toEqual(['Melamina 18 mm blanca','Tubo oval'])
 const mel=lista.find(m=>m.id==='m1')
 expect(mel.tipo).toBe('tablero')
 expect(mel.stock.map(s=>s.cantidad).sort()).toEqual([1,3])
 expect((await pedir(app,'POST','materiales',{nombre:'x'})).status).toBe(403)
})

test('V11.6 · las descargas conservan su tipo y nombre; un tipo raro sale como JSON',()=>{
 const r=(t,d)=>({headers:{get:n=>n==='content-type'?t:n==='content-disposition'?d:null}})
 expect(cabeceras116(r('text/csv; charset=utf-8','attachment; filename="listado.csv"'))).toEqual({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="listado.csv"'})
 expect(cabeceras116(r('text/html','inline'))).toEqual({'Content-Type':'application/json'})
 expect(cabeceras116(r(null,'attachment; filename="a"\r\nX: 1'))).toEqual({'Content-Type':'application/json'})
})
