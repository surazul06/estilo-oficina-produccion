import {expect,test} from 'bun:test'
import {compareLoads,identity,assignPhotos,photoState} from './quality83'
import {reconcile} from './inventory'
test('Agrupa ortografía equivalente sin mezclar espesores',()=>{
 expect(identity(' TUBO  1 MM x 3 M ')).toBe(identity('Tubo 1 mm × 3 m'))
 expect(identity('18 mm')).not.toBe(identity('15 mm'))
})
const row={material:'Módulo 18 mm',unidad:'unidad',color:'Blanco',cantidad:2}
test('Compara por color, diferencia ausencias de ceros y separa unidades',()=>{
 const changes=(next,old=[row])=>compareLoads(next,old).map(r=>r.status)
 expect(changes([{...row,cantidad:0}])).toEqual(['Cambio'])
 expect(changes([{...row,unidad:'und'}])).toEqual(['Igual'])
 expect(changes([{...row,unidad:'caja'}])).toEqual(['Unidad distinta'])
 expect(changes([{...row,color:'Gris'}])).toEqual(['Nueva','Ausente'])
 expect(changes([row,row])).toEqual(['Duplicado'])
})
test('Bloquea equivalentes duplicados antes de crear fichas',()=>{
 const d={mats:[],moves:[],imports:[]}
 const b=reconcile(d,[row,{...row,material:'Modulo 18mm'}],{},()=>{throw Error('duplicado')})
 expect(b.filas.map(f=>f.status)).toEqual(['Pendiente','Pendiente'])
})
test('El lote no sobrescribe una foto que cambió durante la búsqueda',()=>{
 const mats=[{id:'a',nombre:'A'},{id:'b',nombre:'B'}]
 const d={mats:structuredClone(mats)}
 const changes=mats.map(before=>({before,image:{archivoId:'a',source:'Excel'}}))
 d.mats[1].archivoId='otro'
 expect(()=>assignPhotos(d,changes,'editor')).toThrow()
 expect(photoState(d.mats[0])).toBe('Sin imagen')
})
test('La reutilización requiere una nueva verificación y conserva la fuente',()=>{
 const before={id:'a',nombre:'A'}
 const d={mats:[{...before}]}
 assignPhotos(d,[{before,image:{archivoId:'x',from:'b',source:'Excel'}}],'editor')
 expect(photoState(d.mats[0])).toBe('Referencial')
 assignPhotos(d,[{before:d.mats[0]}],'supervisor')
 expect(d.mats[0].photo).toMatchObject({state:'Verificada',by:'supervisor',source:'Excel',from:'b'})
 expect(d.activity83).toHaveLength(2)
})
