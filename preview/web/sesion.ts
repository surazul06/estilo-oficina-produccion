import {team,session} from './session81'
export const area=team?(session.area||session.role):'admin'
export const rol=area==='admin'?'admin':['almacen','editor'].includes(area)?'almacen':'visor'
export const useSesion=()=>({usuario:{id:team?session.id:'local',rol},conSesion:team,cargando:false})
