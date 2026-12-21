import {test,expect} from 'bun:test'
import {replay,loads,lima,flags,validatePlant,compare} from './plant89.mjs'
const op={id:'o',code:'OP-1',due:'2026-12-19'}
const shift={kind:'plan',station:'Corte',worker:'María',machine:'Sierra',target:12,date:'2026-12-20',start:480,duration:240}
const start={kind:'start'},log={kind:'log',units:6,minutes:50,machineMinutes:30}
function fixture(...rows){
 return {production86:[op],plant89:rows.map((row,i)=>({op:'o',at:'2026-12-20T15:00:00Z',id:'e'+i,by:'admin',task:'e0',...row}))}
}
test('Horario de Lima y alertas de programación',()=>{
 expect(lima(Date.parse('2026-12-21T03:00:00Z'))).toBe('2026-12-20T22:00')
 const t=replay(fixture(shift)).tasks[0]
 expect(flags(t,op,'2026-12-20T14:00')).toEqual(['Turno vencido','Entrega en riesgo'])
 expect(()=>replay(fixture({...shift,start:1360}))).toThrow()
})
test('Detecta choques de persona o máquina y acepta turnos consecutivos',()=>{
 expect(()=>replay(fixture(shift,{...shift,machine:'Segunda',worker:' maria '}))).toThrow()
 expect(()=>replay(fixture(shift,{...shift,worker:'Ana'}))).toThrow()
 const s=replay(fixture(shift,{...shift,start:720},{kind:'capacity',date:shift.date,label:'Sierra',type:'Máquina',minutes:360}))
 const resources=loads(s,shift.date)
 expect(resources[0]).toMatchObject({used:480,minutes:360,type:'Máquina'})
 expect(resources[1].minutes).toBe(480)
 expect(loads(s,'2026-12-21')).toEqual([])
})
test('Anular o reprogramar libera solo la franja anterior',()=>{
 const s=replay(fixture(shift,{...shift,kind:'edit',start:720},shift,{kind:'cancel',note:'Cambio de OP'}))
 expect(loads(s,shift.date)[0].used).toBe(240)
 expect(()=>replay(fixture(shift,start,{...shift,kind:'edit'}))).toThrow()
})
test('Una operación real que excede el horario impide doble uso',()=>{
 expect(()=>replay(fixture(shift,{...shift,start:720},start,{...start,task:'e1'}))).toThrow()
})
test('Bloquea avances fuera de secuencia, excesos y doble cierre',()=>{
 const blocked={kind:'block',note:'Falta material'}
 for(const rows of [[log],[start,blocked,log],[start,log,{...log,units:7}],[start,log,log,log]])expect(()=>replay(fixture(shift,...rows))).toThrow()
 const s=replay(fixture(shift,start,log,blocked,{kind:'resume'},log))
 expect(s.tasks[0]).toMatchObject({state:'Terminada',units:12,minutes:100,machineMinutes:60})
})
test('Costos registrados y estimación exacta de la revisión y cantidad',()=>{
 const d=fixture(shift,start,log,log,{kind:'cost',labRate:30,macRate:10,other:20,materials:100})
 const o={...op,bom87:{productId:'p',rev:1,units:12}}
 const base={productId:'p',token:'r1',total:150,n:12}
 const cost=compare({...d,products87:[{id:'p',versions:[{rev:1,token:'r1'}]}],costs88:[base,{...base,n:1,total:20}]},replay(d),o)
 expect(cost.total).toBe(180)
 expect(cost.base).toEqual(base)
 expect(compare(d,replay(d),op).base).toBeUndefined()
})
test('Protege historial y restringe programación al administrador',()=>{
 const d=fixture(shift),user={role:'editor',id:'admin'}
 expect(()=>validatePlant(d,{},user)).toThrow()
 validatePlant(fixture(shift,start),d,user)
 expect(()=>validatePlant(fixture(),d,user)).toThrow()
 expect(()=>validatePlant(fixture({...shift,target:23}),d,user)).toThrow()
})
