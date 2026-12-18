import {team,session} from './session81'
export const rol=team?(session.role==='consulta'?'visor':session.role==='editor'?'almacen':'admin'):'admin'
export const useSesion=()=>({usuario:{id:team?session.id:'local',rol},conSesion:team,cargando:false})
