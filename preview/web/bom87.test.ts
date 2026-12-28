import {test,expect} from 'bun:test'
import {expand,current,updateProduct,validateCatalog,title} from '../server/bom87.mjs'
import {createOP,coverage,prepare} from './coverage86'
function sample(){
 const m=(id,t,u,n)=>({id,nombre:id,tipo:t,unidadCompra:u,stock:[{color:'Gris',cantidad:n}]})
 const d={mats:[m('M','melamina','plancha',1),m('A','accesorio','unidad',15),{...m('T','tubo','m',0),standard:3000},m('I','insumo','kg',3)],orders:[],pieces:[],pendingLengths:[]}
 const line=(mid,qty,waste=0)=>({mid,qty,waste,color:'Gris',length:0,width:0,kerf:0})
 const f={sku:'A-1',name:'Armario',family:'Archivo',base:4,width:800,depth:450,height:1800,lines:[{...line('M',1),width:400,length:600},line('A',8,5),{...line('T',4),length:1000,kerf:3},line('I',0.25)]}
 const p=updateProduct(d,null,'save',f,'editor',false)
 return {d,f,p,v:p.draft}
}
test('Lote base, merma y redondeo al final, con largo y retazo sin multiplicar',()=>{
 const {d,v}=sample()
 const rows=expand(d,v,10)
 expect(rows.map(r=>r.qty)).toEqual([3,21,10,0.625])
 expect(rows[0].offcut).toEqual({l:600,w:400})
 expect(rows[2].length).toBe(1000)
 const state=JSON.stringify(d)
 const sim=coverage(d,{lines:rows},true)
 expect(sim.rows.map(r=>r.request)).toEqual([2,6,15,0])
 expect(JSON.stringify(d)).toBe(state)
})
test('Publicar requiere permisos, medidas y borrador actual',()=>{
 const {d,p,v}=sample()
 expect(()=>updateProduct(d,p.id,'publish',v,'editor',false)).toThrow()
 expect(()=>updateProduct(d,p.id,'publish',{token:'anterior'},'admin',true)).toThrow()
 v.height=0
 expect(()=>updateProduct(d,p.id,'publish',v,'admin',true)).toThrow()
 expect(current(p)).toBeUndefined()
})
test('Rechaza cantidades inválidas, cambios de color y códigos repetidos',()=>{
 const {d,f,v}=sample()
 for(const n of [-1,0,1.1,501])expect(()=>expand(d,v,n)).toThrow()
 expect(()=>updateProduct(d,null,'save',{...f,sku:' a-1 '},'admin',true)).toThrow()
 d.mats[0].stock[0].color='Blanco'
 expect(()=>expand(d,v,1)).toThrow()
})
test('Una nueva revisión conserva la orden y no duplica compras',()=>{
 const {d,p,v,f}=sample()
 updateProduct(d,p.id,'publish',v,'admin',true)
 const lines=expand(d,v,10).map(l=>({...l,length:l.offcut?.l||l.length,width:l.offcut?.w}))
 const op=createOP(d,{code:'OP',project:'Prueba',product:title(p,v,10),lines})
 op.bom87={productId:p.id,units:10,rev:1}
 validateCatalog(d,{},true,'admin')
 const prev=structuredClone(d)
 updateProduct(d,p.id,'save',{...f,base:2,token:v.token},'admin',true)
 updateProduct(d,p.id,'publish',p.draft,'admin',true)
 validateCatalog(d,prev,true,'admin')
 expect(op.lines[0].qty).toBe(3)
 expect(expand(d,current(p),10)[0].qty).toBe(5)
 const request=prepare(d,op,'purchase')
 expect(request.lineas.map(l=>l.cantidad)).toEqual([2,6,15])
 d.orders.push({...request,lineas:request.lineas.map(l=>({...l,recibido:0,compras:[]}))})
 expect(()=>prepare(d,op,'purchase')).toThrow()
 op.bom87.rev=2
 expect(()=>validateCatalog(d,prev,true,'admin')).toThrow()
})
