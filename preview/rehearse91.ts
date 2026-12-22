import {Database} from 'bun:sqlite'
import {stage} from './web/stage91'
import assert from 'node:assert/strict'

export function rehearse(d){
 const current=stage(d),proposed=stage(d,true)
 const db=new Database(':memory:')
 try{
  db.exec(`PRAGMA foreign_keys=ON;
   CREATE TABLE material(id TEXT PRIMARY KEY,tipo TEXT NOT NULL,unidad_compra TEXT NOT NULL);
   CREATE TABLE stock(material_id TEXT REFERENCES material(id),color TEXT,cantidad REAL NOT NULL CHECK(cantidad>=0));
   CREATE UNIQUE INDEX variante ON stock(material_id,ifnull(color,''));
   BEGIN`)
  try{
   for(const m of proposed.materials)db.run('INSERT INTO material VALUES(?,?,?)',[m.id,m.tipo,m.unidad_compra])
   for(const s of proposed.stock)db.run('INSERT INTO stock VALUES(?,?,?)',[s.material_id,s.color,s.cantidad])
   const material=db.query('SELECT * FROM material WHERE id=?')
   const stock=db.query('SELECT cantidad FROM stock WHERE material_id=? AND color IS ?')
   for(const m of d.mats){
    const row=material.get(m.id) as any
    if(!row){assert(proposed.issues.some(x=>x.id===m.id));continue}
    assert.equal(row.tipo,m.tipo==='melamina'?'tablero':m.tipo)
    assert.equal(row.unidad_compra,m.unidadCompra)
    for(const s of m.stock)assert.equal((stock.get(m.id,s.color||null) as any).cantidad,s.cantidad)
   }
  }finally{db.exec('ROLLBACK')}
  for(const table of ['material','stock'])assert.equal((db.query('SELECT count(*) n FROM '+table).get() as any).n,0)
  return {actual:current.materials.length,propuesta:proposed.materials.length,saldos:proposed.stock.length,pendientes:proposed.issues.length,reversion:true}
 }finally{db.close()}
}
if(import.meta.main){
 const data=await Bun.file(process.argv[2]).json()
 if(data.sample!==false||!data.mats?.length)throw Error('Se necesita una copia del equipo con materiales')
 const result=rehearse(data)
 console.log(result)
 if(result.pendientes)process.exitCode=1
}
