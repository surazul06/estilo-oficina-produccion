import {estadoLinea,estadoPedido,TOLERANCIA} from '../../src/domain/pedidos'

// Sumar por separado para que varias recepciones no multipliquen una compra.
export const cantidades102 = `
WITH recibido AS (
 SELECT compra_id, SUM(cantidad) cantidad FROM recepcion
 WHERE anulada_en IS NULL GROUP BY compra_id
)
SELECT l.pedido_id pedido,l.id linea,l.material_id material,l.color,l.cantidad,
 COALESCE(SUM(c.cantidad),0) comprado,COALESCE(SUM(r.cantidad),0) recibido
 FROM linea_pedido l LEFT JOIN compra c ON c.linea_id=l.id AND c.anulada_en IS NULL
 LEFT JOIN recibido r ON r.compra_id=c.id
 WHERE l.anulado_en IS NULL GROUP BY l.id`

type Cantidad={cantidad:number,anulada?:boolean}
type Linea={id:string,materialId:string,color?:string|null,cantidad:number,compras?:Array<Cantidad & {recepciones?:Cantidad[]}>}
type Pedido={id:string,cancelado?:boolean,lineas:Linea[]}
type Fila={pedido:string,linea:string,material:string,color?:string|null,cantidad:number,comprado:number,recibido:number}
const igual=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=TOLERANCIA
function exigir(ok:unknown):asserts ok {
 if(!ok) throw Object.assign(Error('Diferencia entre pedidos del piloto y la réplica oficial'),{status:422})
}
export function conciliar102(pedidos:Pedido[],lista:{id:string,estado:string}[]|null,filas:Fila[]){
 const estados=new Map((lista??[]).map(x=>[x.id,x.estado]))
 const lineas=new Map(filas.map(x=>[x.linea,x]))
 exigir(estados.size===(lista?.length??0)&&lineas.size===filas.length)
 for(const p of pedidos){
  const detalle=p.lineas.map(l=>{
   const f=lineas.get(l.id)
   exigir(f&&f.pedido===p.id&&f.material===l.materialId&&(f.color??null)===(l.color??null))
   lineas.delete(l.id)
   let comprado=0,recibido=0
   for(const c of l.compras??[])if(!c.anulada){
    comprado+=c.cantidad
    for(const r of c.recepciones??[])if(!r.anulada)recibido+=r.cantidad
   }
   exigir(igual(f.cantidad,l.cantidad)&&igual(f.comprado,comprado)&&igual(f.recibido,recibido))
   return estadoLinea(l.cantidad,comprado,recibido)
  })
  if(lista)exigir(estados.get(p.id)===(p.cancelado?'anulado':estadoPedido(detalle)))
  estados.delete(p.id)
 }
 exigir(!lineas.size&&!estados.size)
 return filas.length
}

export const persistidas102=cantidades102.replace(/\b(FROM|JOIN) (recepcion|linea_pedido|compra)\b/g,'$1 rc96_$2')
