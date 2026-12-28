import {expect,test} from 'bun:test'
import {vistas101,elegir101,prioridades101,saldo101} from './puesto101'
test('V10.1 · preferencias nunca amplían permisos',()=>{
 expect(elegir101('planta','gerencia')).toBe('planta')
 expect(elegir101('consulta','compras')).toBe('consulta')
 expect(elegir101('admin','compras')).toBe('compras')
 expect(vistas101('editor')).not.toContain('gerencia')
 expect(vistas101('desconocido')).toEqual(['consulta'])
})
test('V10.1 · las tareas propias van primero y se deduplican',()=>{
 const a={tipo:'Faltantes',area:'almacen',to:'/a'},b={...a,to:'/b',persona:'yo'}
 const items=prioridades101('almacen',[a,b,b,{...a,area:'planta',to:'/c'}],'yo')
 expect(items.map(x=>x.to)).toEqual(['/b','/a'])
 expect(prioridades101('planta',[a,b],'yo')).toHaveLength(0)
})
test('V10.1 · saldo previo descuenta reservas y admite conteo cero',()=>{
 expect(saldo101(8,3,'Salida','5')).toEqual({fisico:3,libre:0})
 expect(saldo101(8,3,'Salida','6').libre).toBe(-1)
 expect(saldo101(8,0,'Conteo manual','0').fisico).toBe(0)
 expect(saldo101(2,0,'Entrada','')).toBeNull()
 expect(saldo101(1.1,0.3,'Devolución','0.2').libre).toBe(1)
})
