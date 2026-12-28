import {test,expect} from 'bun:test'
import {read90,merge90} from './access90.mjs'
import {validar99,rentabilidad,ventana,pendientes99} from './rc99.mjs'
const u={id:'a',role:'admin'},editor={id:'x',role:'editor'}
const registro={clave:'p:a',venta:1000,presupuesto:750,otros:20,by:'a',at:'2026-12-21T10:00:00Z'}
const d={projects94:[{id:'a'}],finanzas99:[registro]}
test('V9.9 · margen agregado por proyecto, parciales y pérdidas',()=>{
 const j={o:{closed:true},done:true,cost:{total:540}}
 expect(rentabilidad([j],registro)).toMatchObject({utilidad:440,margen:44,desvio:-190})
 expect(rentabilidad([j,{...j,cost:{total:null}}],registro).margen).toBeNull()
 expect(rentabilidad([{...j,done:false}],registro).margen).toBeNull()
 expect(rentabilidad([j,j],registro).margen).toBe(-10)
 expect(rentabilidad([j],null).margen).toBeNull()
 expect(rentabilidad([j],{...registro,venta:0}).margen).toBeNull()
})
test('V9.9 · ventas privadas, historial inmutable y continuidad de edición',()=>{
 expect(read90(d,false).finanzas99).toBeUndefined()
 expect(merge90(read90(d,false),d,editor,[]).finanzas99).toEqual(d.finanzas99)
 expect(()=>merge90(d,d,editor,[])).toThrow()
 expect(()=>validar99(d,{},u)).not.toThrow()
 expect(()=>validar99({...d,finanzas99:[]},d,u)).toThrow()
 for(const cambio of [{by:'b'},{venta:-1},{clave:'p:b'},{otros:1.234}]){
  expect(()=>validar99({...d,finanzas99:[{...registro,...cambio}]},{},u)).toThrow()
 }
})
test('V9.9 · Gantt respeta medianoche y fechas límite',()=>{
 expect(ventana('2026-12-28',7).at(-1)).toBe('2027-01-03')
 expect(ventana('2026-02-27',3)[2]).toBe('2026-03-01')
})
test('V9.9 · avisos leídos, por responsable, silenciados y reabiertos',()=>{
 const a={tipo:'Bloqueos',persona:'a',to:'x',titulo:'Corte',detalle:'Falla'}
 const opts={solo:true,tipos:['Bloqueos']}
 const r=pendientes99([a,a,{...a,persona:'b'},{...a,tipo:'Retrasos'}],opts,[],'a')
 expect(r).toHaveLength(1)
 expect(pendientes99([a],opts,[r[0].id],'a')).toHaveLength(0)
 expect(pendientes99([{...a,detalle:'Otra'}],opts,[r[0].id],'a')).toHaveLength(1)
})
