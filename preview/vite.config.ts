import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import {resolve,dirname} from 'node:path'
import {produccion} from './server/entorno.mjs'

// Reutilizar las pantallas de la aplicación, con datos locales solo en esta compilación.
export default defineConfig({
  plugins:[{
    name:'almacen-aislado',enforce:'pre',
    resolveId(source,importer){
      if(source==='/src/web/main.tsx')return resolve('preview/web/main.tsx')
      if(!importer||!source.startsWith('.'))return
      for(const name of ['api','subida','sesion']){
        if(resolve(dirname(importer),source)===resolve('src/web',name))return resolve('preview/web',name+'.ts')
      }
    },
    transformIndexHtml(html){
      return html.replace(/<link rel="manifest".*?\/>/,'').replace('<title>Estilo Oficina</title>','<meta http-equiv="Content-Security-Policy" content="connect-src \'self\'; img-src https://encrypted-tbn0.gstatic.com https://encrypted-tbn1.gstatic.com https://encrypted-tbn2.gstatic.com https://encrypted-tbn3.gstatic.com \'self\' blob: data:; form-action \'none\'; object-src \'none\'"><title>'+(produccion(process.env)?'Estilo Oficina':'Estilo Oficina · V11.5 de prueba')+'</title>')
    },
    closeBundle(){
      if(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='codex/almacen-v8-preview')
        execFileSync('node',['preview/compile92.mjs'],{stdio:'inherit'})
      if(produccion(process.env))execFileSync('node',['preview/compile-produccion.mjs'],{stdio:'inherit'})
    },
    generateBundle(_,bundle){
      this.emitFile({type:'asset',fileName:'avisos100/worker.js',source:readFileSync('preview/web/avisos100.js','utf8')})
      const paths=Object.values(bundle).flatMap(x=>x.type==='chunk'?Object.keys(x.modules):[])
      if(!paths.some(x=>x.endsWith('/preview/web/main.tsx'))||paths.some(x=>/\/src\/(api\/|web\/(api|sesion|subida|main)\.tsx?$)/.test(x)))this.error('No se pudo garantizar el aislamiento de la prueba')
    }
  },react(),tailwind()],
  resolve:{alias:{'@':resolve('src')}},
  build:{outDir:'dist'}
})
