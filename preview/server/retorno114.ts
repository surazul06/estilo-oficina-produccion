import {restaurar96} from './restore96'

// Recupera una copia ya registrada. No crea una copia nueva para dar por válida la anterior.
export async function retorno114(c,io,origen){
 const {revision,payload}=origen
 const row=(await c.execute({sql:'SELECT referencia,digest,archivos,revision FROM eo114_respaldo_privado WHERE revision=? ORDER BY fecha DESC,rowid DESC LIMIT 1',args:[revision]})).rows[0]
 if(!row||!row.referencia.startsWith('piloto96/'+revision+'-'))throw Error('Falta respaldo de la revisión anterior')
 const recuperada=await restaurar96(io,row,{payload,archivos:row.archivos})
 if(recuperada.revision!==revision)throw Error('Revisión anterior distinta')
 return {revision,adjuntos:row.archivos,restaurado:true}
}
