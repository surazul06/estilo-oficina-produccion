import {test,expect} from 'bun:test'
import {Database} from 'bun:sqlite'
import {stage} from './stage91'
const m={id:'m',tipo:'melamina',nombre:'Roble',unidadCompra:'plancha',unidadConsumo:'plancha',factorConversion:1,stock:[{color:'Natural',cantidad:4,actualizadoEn:'2026-12-21'}]}
test('V9.1 · ensayo reversible en SQLite en memoria, sin mezclar perfiles y tubos',()=>{
 const d={mats:[m,{...m,id:'p',tipo:'perfil',nombre:'Perfil L'}]},original=structuredClone(d)
 const {materials,stock,issues}=stage(d,false)
 expect(stage(d,true).materials.map(x=>x.tipo)).toEqual(['tablero','perfil'])
 expect(stage({mats:[{...m,tipo:'desconocido'}]},true).materials).toHaveLength(0)
 expect(issues.map(x=>x.id)).toEqual(['p'])
 expect(d).toEqual(original)
 const db=new Database(':memory:')
 db.exec('PRAGMA foreign_keys=ON; CREATE TABLE material(id TEXT PRIMARY KEY,tipo TEXT NOT NULL,unidad_compra TEXT NOT NULL); CREATE TABLE stock(material_id TEXT REFERENCES material(id),color TEXT,cantidad REAL CHECK(cantidad>=0),UNIQUE(material_id,color)); BEGIN')
 for(const x of materials)db.run('INSERT INTO material VALUES(?,?,?)',[x.id,x.tipo,x.unidad_compra])
 for(const x of stock)db.run('INSERT INTO stock VALUES(?,?,?)',[x.material_id,x.color,x.cantidad])
 expect(db.query('SELECT tipo,unidad_compra,cantidad FROM material JOIN stock ON material_id=id').all()).toEqual([{tipo:'tablero',unidad_compra:'plancha',cantidad:4}])
 db.exec('ROLLBACK')
 expect(db.query('SELECT * FROM material').all()).toEqual([])
 db.close()
})
test('V9.1 · excluye materiales completos si una variante no es válida',()=>{
 for(const bad of [{...m.stock[0],color:'NATURAL'},{...m.stock[0],color:'Azul',cantidad:-1}]){
  const result=stage({mats:[{...m,stock:[...m.stock,bad]}]})
  expect(result.stock).toEqual([])
  expect(result.issues).toHaveLength(1)
 }
})
import {rehearse} from '../rehearse91'
test('V9.1 · el ensayo compara unidades y cantidades y revierte las dos tablas',()=>{
 expect(rehearse({mats:[m,{...m,id:'p',tipo:'perfil',nombre:'Perfil L'}]})).toEqual({actual:2,propuesta:2,saldos:2,pendientes:0,reversion:true})
})
