import {test,expect} from 'bun:test'
import {createHash} from 'node:crypto'
import {huellaDe} from './HuellaClave'

test('la huella de una clave guardada es la misma que comprueba el servidor al entrar',async()=>{
 const clave='0123456789abcdef'.repeat(4)
 expect(await huellaDe('  '+clave.toUpperCase()+' ')).toBe(createHash('sha256').update(clave).digest('hex'))
 await expect(huellaDe('corta')).rejects.toThrow('64 caracteres')
})
