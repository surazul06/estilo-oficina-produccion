// Code 39. Cada máscara indica las tres barras o espacios anchos del símbolo.
const symbols='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*'
const patterns=[52,289,97,352,49,304,112,37,292,100,265,73,328,25,280,88,13,268,76,28,259,67,322,19,274,82,7,262,70,22,385,193,448,145,400,208,133,388,196,168,162,138,42,148]
export function barcode(code){
 if(!code||code.length>14||[...code].some(c=>!symbols.includes(c)||c==='*'))return null
 let width=12,path=''
 for(const c of '*'+code+'*'){
  const mask=patterns[symbols.indexOf(c)]
  for(let i=8;i>=0;i--){
   const n=mask&(1<<i)?3:1
   if(i%2===0)path+='M'+width+' 0h'+n+'v38h-'+n+'z'
   width+=n
  }
  width++
 }
 return {width:width+12,path}
}
