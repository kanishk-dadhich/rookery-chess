import { defineConfig } from 'vite'
import type { ViteDevServer, PreviewServer } from 'vite'
import react from '@vitejs/plugin-react'
import { handle } from './server/api.ts'
import { database } from './tests/adapter.ts'

function localApi(server: ViteDevServer | PreviewServer) {
  const db = database('rookery.sqlite')
  server.middlewares.use('/api/chess',async(req,res)=>{
    const parts: Buffer[]=[]
    for await(const chunk of req)parts.push(chunk)
    const url='http://'+req.headers.host
    const request=new Request(url+'/api/chess',{
      method:req.method,
      headers:{origin:req.headers.origin??url},
      body: req.method==='POST'?Buffer.concat(parts):undefined
    })
    const response=await handle(request,db)
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(await response.text())
  })
}

export default defineConfig({
  base:'./',
  plugins:[react(),{
    name:'rookery-api',
    configureServer:localApi,
    configurePreviewServer:localApi,
    transformIndexHtml(html){
      const api=process.env.ROOKERY_API
      if(!api)return html
      return html.replace('name="rookery-api" content=""','name="rookery-api" content="'+new URL(api).origin+'"')
    }
  }]
})

