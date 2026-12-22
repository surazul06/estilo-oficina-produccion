import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'

// La clave pertenece al entorno de ensayo. Cada objeto se autentica con su ruta completa.
export function cifrar113(io,hex){
 if(typeof hex!=='string'||!/^[a-f0-9]{64}$/.test(hex))throw Error('Clave de respaldo ausente')
 const key=Buffer.from(hex,'hex')
 function ruta(p){
  if(!/^piloto96\/\d+-[a-f0-9-]{36}\/(respaldo\.json|[a-f0-9-]{36})$/i.test(p))throw Error('Destino de copia inválido')
  return Buffer.from('EO113:'+p)
 }
 return {
  async write(p,bytes){
   const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv)
   c.setAAD(ruta(p))
   const body=Buffer.concat([c.update(bytes),c.final()])
   await io.write(p,Buffer.concat([iv,c.getAuthTag(),body]))
  },
  async read(p){
   if(p.startsWith('v81/'))return io.read(p)
   const aad=ruta(p),data=await io.read(p)
   if(!data||data.length<28)throw Error('Respaldo incompleto')
   const c=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
   c.setAAD(aad)
   c.setAuthTag(data.subarray(12,28))
   return Buffer.concat([c.update(data.subarray(28)),c.final()])
  }
 }
}
export function pendientes113(auditoria,cuentas){
 const activas=cuentas.filter(x=>x.activo)
 return {sinConteo:auditoria.sinConteo,excel:auditoria.excel.total,
  titulares:activas.filter(x=>x.estado!=='conforme').length,
  roles:activas.filter(x=>!x.destino||x.destino==='excluir').length,
  produccionAutorizada:false}
}
export async function registrar113(c,b,version:113|114|115=113){
 if(b.recuperada!==true||!Number.isSafeInteger(b.revision)||!/^piloto96\/\d+-[a-f0-9-]{36}\/$/.test(b.referencia)||!b.referencia.startsWith('piloto96/'+b.revision+'-')||!/^[a-f0-9]{64}$/.test(b.digest))throw Error('Referencia sin verificar')
 const tabla=version===115?'eo115_respaldo_privado':version===114?'eo114_respaldo_privado':'eo113_respaldo_privado'
 await c.batch(['CREATE TABLE IF NOT EXISTS '+tabla+' (referencia TEXT PRIMARY KEY, revision INTEGER NOT NULL, digest TEXT NOT NULL, archivos INTEGER NOT NULL, fecha TEXT NOT NULL)',
  {sql:'INSERT INTO '+tabla+' VALUES (?,?,?,?,?)',args:[b.referencia,b.revision,b.digest,b.archivos,new Date().toISOString()]}],'write')
}
