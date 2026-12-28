import {useState} from 'react'

// La huella se calcula en el navegador: la clave no se envía ni se guarda.
export async function huellaDe(clave:string){
 const limpia=clave.trim().toLowerCase()
 if(!/^[a-f0-9]{64}$/.test(limpia))throw Error('La clave privada debe tener 64 caracteres. Comprueba que la copiaste completa.')
 const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(limpia))
 return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('')
}

export function HuellaClave(){
 const [huella,set]=useState(''),[msg,say]=useState('')
 async function calcular(e){
  e.preventDefault()
  const form=e.currentTarget
  try{set(await huellaDe(String(new FormData(form).get('clave'))));form.reset();say('')}
  catch(err){set('');say(err.message)}
 }
 async function copiar(){
  try{await navigator.clipboard.writeText(huella);say('Huella copiada.')}
  catch{say('No se pudo copiar. Selecciona el texto manualmente.')}
 }
 return <details className="box"><summary style={{cursor:'pointer'}}>Ya tengo una clave: ver su huella</summary>
 <p>Sirve para activar tu clave guardada sin crear otra. Se calcula en este dispositivo y la clave no se envía.</p>
 <form className="vform" onSubmit={calcular}><label>Mi clave guardada<input name="clave" type="password" autoComplete="current-password" autoCapitalize="none" spellCheck={false} required/></label><button className="sub">Ver huella</button></form>
 {huella&&<><label>Huella SHA-256<input className="pick" style={{width:'100%',boxSizing:'border-box'}} readOnly value={huella}/></label><button className="action" onClick={copiar}>Copiar huella</button></>}
 <p role="status">{msg}</p></details>
}
