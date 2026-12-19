import {useState} from 'react'
import {compareLoads} from './quality83'
export function Compare83({b,list}){
 const [id,set]=useState(''),[scope,filter]=useState('Diferencias')
 const prior=list.slice(list.indexOf(b)+1).filter(x=>!x.undone)
 const prev=prior.find(x=>x.id===id)||prior[0]
 if(!prev)return <p className="muted82">Primera carga disponible. Con el siguiente Excel podrás comparar cantidades por material y color.</p>
 const rows=compareLoads(b.filas,prev.filas),changes=rows.filter(r=>r.status!=='Igual')
 const show=scope==='Diferencias'?changes:rows.filter(r=>r.status===scope)
 return <details className="box compare83"><summary>Comparar cargas · {changes.length} diferencias</summary>
 <p>Compara cantidades del archivo antes de ajustes. Una fila ausente conserva su saldo.</p>
 <label>Archivo anterior <select className="pick" value={prev.id} onChange={e=>{set(e.target.value);filter('Diferencias')}}>{prior.map(x=><option key={x.id} value={x.id}>{x.name} · {new Date(x.at).toLocaleString('es-PE',{timeZone:'America/Lima'})}</option>)}</select></label>
 <div className="filters82">{['Diferencias',...new Set(rows.map(r=>r.status))].map(s=><button key={s} aria-pressed={s===scope} onClick={()=>filter(s)}>{s} · {s==='Diferencias'?changes.length:rows.filter(r=>r.status===s).length}</button>)}</div>
 {show.map(({x,y,status},i)=><div className="ledger" key={i}><b>{(y||x).material} {(y||x).color}</b><span>{x?x.cantidad+' '+x.unidad:'—'} → {y?y.cantidad+' '+y.unidad:'—'}</span><span>{status}</span></div>)}</details>
}
