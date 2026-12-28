import {unzipSync,strFromU8} from 'fflate'
import {canon} from './lotes'
// Solo imágenes internas del libro ancladas justo debajo del nombre del perfil.
export async function attach(body,sheets,d,batch,save){
 let size=0
 const files=unzipSync(new Uint8Array(body),{filter(f){
   if(!/^xl\/(workbook.xml|_rels\/workbook.xml.rels|worksheets\/_rels\/sheet\d+.xml.rels|drawings\/.*xml(?:.rels)?|media\/.*\.(jpg|jpeg|png))$/i.test(f.name))return false
   size+=f.originalSize
   return size<24000000&&f.originalSize<5000000
 }})
 const all=(el,tag)=>Array.from(el?.getElementsByTagNameNS('*',tag)??[])
 const read=(file,tag)=>files[file]?all(new DOMParser().parseFromString(strFromU8(files[file]),'application/xml'),tag):[]
 const rel=(dir,file)=>read(dir+'_rels/'+file+'.rels','Relationship').filter(r=>r.getAttribute('TargetMode')!=='External')
 const refs=rel('xl/','workbook.xml')
 for(const entry of read('xl/workbook.xml','sheet')){
 const sheet=sheets.find(s=>s.sheet===entry.getAttribute('name'))
 if(!sheet)continue
 const file=refs.find(r=>r.getAttribute('Id')===entry.getAttribute('r:id'))?.getAttribute('Target')?.split('/').pop()
 for(const drawing of rel('xl/worksheets/',file).filter(x=>x.getAttribute('Type')?.endsWith('/drawing'))){
 const name=drawing.getAttribute('Target').split('/').pop(),links=rel('xl/drawings/',name)
 for(const anchor of read('xl/drawings/'+name,'from')){
 const row=Number(all(anchor,'row')[0]?.textContent),col=Number(all(anchor,'col')[0]?.textContent)
 const title=sheet.data[row-1]?.[col]
 if(typeof title!=='string')continue
 const f=batch.filas.find(f=>f.hoja===sheet.sheet&&f.fila===row&&f.material.toLowerCase()===canon(title.trim()).toLowerCase()&&f.piezas)
 const m=d.mats.find(m=>m.id===f?.materialId)
 if(!m||m.archivoId||m.imagenUrl)continue
 const id=all(anchor.parentNode,'blip')[0]?.getAttribute('r:embed')
 const target=links.find(r=>r.getAttribute('Id')===id)?.getAttribute('Target')
 if(!target)continue
 const bytes=files['xl/media/'+target.split('/').pop()]
 if(!bytes||!(bytes[0]===255&&bytes[1]===216||bytes[0]===137&&bytes[1]===80))continue
 m.archivoId=await save(new Blob([bytes],{type:bytes[0]===255?'image/jpeg':'image/png'}))
 m.photo={source:'Excel',state:'Referencial',at:batch.at}
 batch.images=(batch.images||0)+1
 }
 }
 }
}
