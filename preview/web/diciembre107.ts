// Solo para el libro contrastado. Otra versión requiere revisar sus propias celdas.
export const diciembre107='35-70-82-179-113-99-127-208-39-234-83-133-126-177-69-105-165-146-0-93-205-124-134-181-69-246-130-69-12-184-64-98'
const evidencia=[
 ['L23','moladora',2,3,'H23 registra 2 y N23 añade una compra. L23 registra 3.'],
 ['L27','lima truper',1,3,'L27 registra 3. H27 registra 1 como referencia.'],
 ['L29','comba de goma',1,3,'L29 registra 3. H29 registra 1 como referencia.'],
 ['L30','comba',1,3,'L30 registra 3. H30 registra 1 como referencia.'],
 ['L35','martillo',2,1,'H35 registra 2 e I35 indica uno roto. L35 registra 1 utilizable.'],
 ['L39','alicate prensa',null,2,'K39 y L39 registran 2. En G39 y H39 no hay otra lectura.']
] as const
export function documentar107(tools,fingerprint,d={} as any){
 if(fingerprint!==diciembre107)return 0
 let n=0
 for(const [source,name,alt,count,nota] of evidencia){
  const grupo=tools.filter(t=>t.dept==='Planta 2'&&t.name.trim().toLowerCase()===name)
  const t=grupo[0]
  if(grupo.length!==1||t.source!==source||!t.review||t.alt!==alt||t.count!==count||d.confirmed?.[t.id]!=null||d.gearLog?.some(x=>x.tid===t.id&&!x.end))continue
  t.review=false
  t.evidencia107=nota
  t.remark=nota+' Conciliación documental de diciembre. Sin conteo físico.'
  n++
 }
 return n
}
