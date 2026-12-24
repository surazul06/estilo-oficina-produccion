import {test,expect} from 'bun:test'
import {crearDbMemoria} from '../../src/db/cliente'
import {aplicacionDiseno116,atender116} from './diseno116'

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
 for(const ruta of ['materiales','pedidos','stock','archivos/x','pendientes'])expect((await pedir(app,'GET',ruta)).status).toBe(403)
 expect((await pedir(app,'TRACE','modelos')).status).toBe(403)
})

test('V11.6 · una persona de consulta solo lee',async()=>{
 const db=await crearDbMemoria()
 const app=aplicacionDiseno116(db,{id:'luz',area:'consulta'})
 expect((await pedir(app,'GET','modelos')).status).toBe(200)
 expect((await pedir(app,'PUT','checklists/minedu_ebr',{puntos:[{texto:'x'}]})).status).toBe(403)
})
