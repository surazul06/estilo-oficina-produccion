import {useId} from 'react'
export function Art({m}){
 const s=m.nombre.toUpperCase(),id=useId().replace(/:/g,''),c=/NEGRO/.test(s)?'#303841':/GRIS|PLOMO/.test(s)?'#9aa3ad':/MARRON/.test(s)?'#875138':/HAYA/.test(s)?'#cea879':'#fafafa'
 const steel='url(#'+id+')',dark='#536272',line='#7a8795'
 return <svg viewBox="0 0 180 108" aria-hidden="true" fill={steel} stroke={line} strokeWidth="1.3" strokeLinejoin="round">
 <defs><linearGradient id={id} x2=".25" y2="1"><stop stopColor="#8293a3"/><stop offset=".18" stopColor="#f9fbfc"/><stop offset=".48" stopColor="#bfcbd3"/><stop offset=".66" stopColor="#edf2f4"/><stop offset="1" stopColor="#8594a4"/></linearGradient></defs>
 {/BISAGRA/.test(s)?<g transform="rotate(-23 90 54)"><rect x="88" y="23" width="30" height="62" rx="6"/><rect x="96" y="28" width="13" height="52" rx="5" fill={dark}/><ellipse cx="52" cy="60" rx="29" ry="20"/><rect x="20" y="41" width="65" height="24" rx="11"/><ellipse cx="52" cy="52" rx="21" ry="16" fill={dark}/><ellipse cx="52" cy="56" rx="17" ry="11"/><path d="M53 43h20l11-5h53v24H80l-9-4H53Z"/><rect x="74" y="39" width="14" height="24" rx="3"/><rect x="85" y="44" width="58" height="14" rx="5"/>{[29,96,119].map(x=><g key={x}><circle cx={x} cy="52" r="5" fill="#72818f"/><path d={'M'+(x-3)+' 52h6m-3-3v6'} stroke="white"/></g>)}</g>:
 /GARRUCHA/.test(s)?<g><circle cx="87" cy="68" r="29" fill="#283340"/><circle cx="94" cy="68" r="25" fill="#44505d"/><circle cx="94" cy="68" r="17"/><path d="M66 23h47l-10 49-17 3Z"/><circle cx="94" cy="68" r="6"/><rect x="49" y="14" width="82" height="12" rx="4"/><path d="M111 35l24 9-3 10-24-9" fill={dark}/></g>:
 /TORNILLO/.test(s)?<g transform="rotate(-28 90 52)"><path d="M35 34l24 12h73l20 8-20 8H59L35 74Z"/><ellipse cx="35" cy="54" rx="9" ry="20"/><path d="M31 54h8m-4-10v20" stroke={dark} strokeWidth="3"/>{Array.from({length:10},(_,i)=><path key={i} d={'M'+(61+i*7)+' 43l6 22'} strokeWidth="3"/>)}</g>:
 /VIDRIO|ACRILICO|MELAMINA|LIJA/.test(s)?<g>{[12,6,0].map(y=><path key={y} transform={'translate(0 '+y+')'} d="M18 56l94-39 53 24-96 43Z" fill={m.tipo==='vidrio'?'#c8e8ea':y?'#cfa072':c} opacity=".87"/>)}</g>:
 /CINTA|CORNIFIX|PASACABLE CIRC/.test(s)?<g><path fill={c} d="M44 40v26a46 23 0 0 0 92 0V40"/><ellipse cx="90" cy="40" rx="46" ry="23" fill={c}/><ellipse cx="90" cy="40" rx="30" ry="14" fill={dark}/><ellipse cx="90" cy="45" rx="23" ry="8" fill="#abb5ba"/></g>:
 /TIRADOR|CORREDERA|CHAPATRAMPA|TUBO|PERFIL/.test(s)?<g transform="rotate(-22 90 54)">{/TIRADOR/.test(s)&&<path d="M34 49v28h10V49h90v28h10V49Z"/>}<rect x="22" y="38" width="136" height="20" rx="5"/><ellipse cx="26" cy="48" rx="5" ry="10" fill={dark}/><path d="M32 43h120" stroke="white"/></g>:
 /AEROSOL|PEGAMENTO|SILICONA|SIKAFLEX|LUBRICANTE/.test(s)?<g><rect x="76" y="9" width="28" height="22" rx="5" fill={c}/><rect x="70" y="27" width="40" height="71" rx="7"/><path d="M70 41h40v42H70" fill="#264664"/><path d="M70 65l40-13v9L70 74Z" fill="#f68b43"/></g>:
 <g><path d="M45 33l49-18 42 18v44L86 94 45 75Z" fill="#d7b78f"/><path d="M45 33l41 18 50-18M86 51v43M68 25l41 18v16" fill="none" stroke="#947451" strokeWidth="3"/></g>}
 </svg>
}
