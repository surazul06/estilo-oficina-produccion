import {normalizarTexto} from '../../src/domain/texto'
import {esUnidadEntera} from '../../src/domain/unidades'
function rechazar(status):never{throw Object.assign(Error('Cambio de saldo detenido'),{status})}
export function cambio115(d,b,rev){
 if(!Number.isSafeInteger(b?.rev)||b.rev!==rev)rechazar(409)
 if(!Number.isFinite(b.cantidad)||b.cantidad<0||typeof b.id!=='string'||(b.color!=null&&typeof b.color!=='string'))rechazar(422)
 const m=d.mats.find(x=>x.id===b.id)
 if(!m)rechazar(404)
 if(['tubo','perfil'].includes(m.tipo)||esUnidadEntera(m.unidadCompra)&&!Number.isInteger(b.cantidad))rechazar(422)
 const filas=m.stock.filter(s=>normalizarTexto(s.color||'')===normalizarTexto(b.color||''))
 if(filas.length!==1)rechazar(409)
 return {color:filas[0].color??null,cantidad:b.cantidad}
}

